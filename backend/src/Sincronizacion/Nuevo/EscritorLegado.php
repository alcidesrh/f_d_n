<?php

declare(strict_types=1);

namespace App\Sincronizacion\Nuevo;

use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoEncomienda;
use App\Entity\Enum\ModalidadEncomienda;
use App\Entity\Enum\OperacionEncomienda;
use App\Sincronizacion\Legado\ConexionLegado;
use App\Venta\Excepcion\AsientosNoDisponibles;
use App\Venta\Excepcion\SaldoInsuficiente;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Facturacion\CertificadorSimulado;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Money\Currency;
use Money\Money;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Escribe en el legado lo que se hace aquí (ADR-042): boletos (verificando
 * que el asiento siga libre allá), sus cambios de estado, clientes,
 * encomiendas y los datos de la factura electrónica. Lo que vende una
 * agencia se cobra allá, de su saldo, con un voucher por boleto (ADR-087).
 *
 * Todo lo que escribe lleva `identificador_web` con el prefijo `FDN:`: así la
 * importación no lo trae de vuelta y la conciliación encuentra lo que quedó
 * huérfano. Lo que el legado exige y aquí no existe (un usuario del legado,
 * una serie de factura) sale de lo más parecido o de
 * `SINCRONIZACION_USUARIO_LEGADO`.
 */
class EscritorLegado
{
    /** `boleto_documento_tipo` del voucher de internet: así escribía FDN los de la página antes. */
    private const DOCUMENTO_VOUCHER_INTERNET = 8;

    /** @var array<int, ?int> usuario de aquí → del legado (o null si no existe allá) */
    private array $usuarios = [];

    public function __construct(
        private readonly ConexionLegado $legado,
        private readonly Connection $db,
        #[Autowire(env: "default::int:SINCRONIZACION_USUARIO_LEGADO")] private readonly ?int $usuarioRespaldo = null,
    ) {}

    /** Tras un error: la próxima escritura abre otra conexión (la de ahora pudo morir). */
    public function cerrarConexion(): void
    {
        $this->legado->cerrar();
    }

    // ─── Boletos ───────────────────────────────────────────────────

    /**
     * Escribe los boletos en el legado en una transacción, después de
     * comprobar con bloqueo que sus asientos están libres allá (boletos que
     * ocupan y reservaciones vigentes).
     *
     * @param list<BoletoParaLegado> $boletos
     * @param list<string>           $liberados boletos del legado que la misma operación libera
     *                                          (una reasignación entre asientos de la selección)
     *
     * @return array<string, int> clave → id del boleto en el legado
     *
     * @throws AsientosNoDisponibles si el legado ya los vendió
     * @throws SaldoInsuficiente     si lo de una agencia no alcanza con su saldo allá (`cobrarAgencias`)
     */
    public function ocupar(array $boletos, array $liberados = []): array
    {
        if ($boletos === []) {
            return [];
        }

        return $this->legado->transaccion(function () use ($boletos, $liberados): array {
            $ids = [];
            $porSalida = [];
            foreach ($boletos as $b) {
                $porSalida[$b->salidaLegado][] = $b;
            }
            $asientos = [];
            foreach ($porSalida as $salida => $deSalida) {
                $asientos[$salida] = $this->asientosLibres($salida, array_map(static fn(BoletoParaLegado $b) => $b->asiento, $deSalida), $liberados);
            }
            $vouchers = $this->cobrarAgencias($boletos);
            foreach ($porSalida as $salida => $deSalida) {
                foreach ($deSalida as $b) {
                    try {
                        $ids[$b->clave] = $this->insertarBoleto($b, $asientos[$salida][$b->asiento], $vouchers[$b->clave] ?? null);
                    } catch (\PDOException $e) {
                        // El índice único del legado (salida, asiento, estado): otro lo ocupó.
                        if (str_contains($e->getMessage(), "CUSTOM_IDX_BOLETO_SALIDA_ASIENTO_ESTADO")) {
                            throw AsientosNoDisponibles::numeros([$b->asiento]);
                        }

                        throw $e;
                    }
                }
            }

            return $ids;
        });
    }

    /**
     * Cambia el estado de un boleto del legado y lo anota en su bitácora.
     * Si el nuevo estado vuelve a ocupar el asiento (revertir una
     * cancelación), primero comprueba que siga libre allá. Si lo anula y
     * tiene voucher de agencia, anula el voucher y le devuelve el importe a
     * la agencia (ADR-087).
     *
     * @param ?int $reintegro centavos que se le devolvieron aquí a la agencia (el precio
     *                        del boleto); sin él, el importe del voucher
     *
     * @throws AsientosNoDisponibles
     */
    public function cambiarEstado(string $legacyId, int $estado, ?int $usuario, string $descripcion, ?int $reintegro = null): void
    {
        $this->legado->transaccion(function () use ($legacyId, $estado, $usuario, $descripcion, $reintegro) {
            $actual = $this->legado->fila(
                "SELECT b.id, b.estado_id, b.salida_id, b.voucher_agencia_id, ba.numero FROM boleto b WITH (UPDLOCK)
                   LEFT JOIN bus_asiento ba ON ba.id = b.asiento_bus_id WHERE b.id = :id",
                ["id" => $legacyId],
            ) ?? throw new \RuntimeException("El boleto {$legacyId} no está en el legado.");
            if ((int) $actual["estado_id"] === $estado) {
                return;
            }
            if (Traduccion::ocupa($estado) && !Traduccion::ocupa((int) $actual["estado_id"])) {
                $this->asientosLibres((int) $actual["salida_id"], [(int) $actual["numero"]], [$legacyId]);
            }
            $usuarioLegado = $this->usuario($usuario);
            $this->legado->ejecutar(
                "UPDATE boleto SET estado_id = :estado, fecha_actualizacion = GETDATE(), usuario_actualizacion_id = :usuario WHERE id = :id",
                ["estado" => $estado, "usuario" => $usuarioLegado, "id" => $legacyId],
            );
            $this->bitacoraBoleto((int) $legacyId, $estado, $usuarioLegado, $descripcion);
            if ($estado === Traduccion::estadoBoleto(EstadoBoletoAsiento::ANULADO) && $actual["voucher_agencia_id"] !== null) {
                $this->anularVoucher((int) $actual["voucher_agencia_id"], $usuarioLegado, $reintegro);
            }
        });
    }

    /**
     * Cobra en el legado lo que venden las agencias, como él: un
     * `boleto_voucher_agencia` por boleto y su importe descontado del saldo
     * de la agencia (`estacion.agencia_saldo`, o de la bonificación si el
     * saldo no alcanza: `CobroAgencia`), con la fila de la agencia bloqueada
     * hasta el commit. Una reasignación lleva su voucher en cero, como allá:
     * lo cobró el boleto del que viene. Va en la transacción de los asientos:
     * si algo falla, allá no queda ni el cobro ni el boleto.
     *
     * @param list<BoletoParaLegado> $boletos
     *
     * @return array<string, int> clave del boleto → id de su voucher
     *
     * @throws SaldoInsuficiente si el saldo de la agencia allá no alcanza
     */
    private function cobrarAgencias(array $boletos): array
    {
        $porAgencia = [];
        foreach ($boletos as $b) {
            if ($b->agencia !== null) {
                $porAgencia[$b->agencia][] = $b;
            }
        }
        ksort($porAgencia);
        $vouchers = [];
        $empresas = [];
        foreach ($porAgencia as $agencia => $deAgencia) {
            $fila = $this->legado->fila(
                "SELECT agencia_saldo, agencia_bonificacion FROM estacion WITH (UPDLOCK) WHERE id = :id AND tipoEstacion_id = :tipo",
                ["id" => $agencia, "tipo" => Traduccion::ESTACION_AGENCIA],
            ) ?? throw new VentaRechazada("La agencia no está en el sistema anterior: su venta no se puede cobrar allá.", "agencia_sin_legado", 409);
            $saldo = Traduccion::centavos($fila["agencia_saldo"]);
            $bono = Traduccion::centavos($fila["agencia_bonificacion"]);
            $importes = array_map(static fn(BoletoParaLegado $b) => $b->reasignadoDe === null ? $b->precio : 0, $deAgencia);
            $deBono = CobroAgencia::repartir($saldo, $bono, $importes)
                ?? throw SaldoInsuficiente::para(new Money(array_sum($importes), new Currency($this->sigla($deAgencia[0]->moneda))), $saldo + $bono);

            $descuento = ["saldo" => 0, "bono" => 0];
            foreach ($deAgencia as $i => $b) {
                $usuario = $this->usuario($b->usuario)
                    ?? throw new VentaRechazada("Su usuario no está en el sistema anterior, donde se cobra el saldo de la agencia: no puede vender por ahora.", "usuario_sin_legado", 409);
                $moneda = $b->moneda ?? Traduccion::GTQ;
                $empresas[$b->salidaLegado] ??= $this->legado->valor("SELECT empresa_id FROM salida WHERE id = :id", ["id" => $b->salidaLegado]);
                $vouchers[$b->clave] = $this->legado->insertar("boleto_voucher_agencia", [
                    "empresa_id" => $empresas[$b->salidaLegado],
                    "moneda_id" => $moneda,
                    "tipo_cambio_id" => $this->tipoCambio($moneda) ?? throw new \RuntimeException("El legado no tiene tipo de cambio para la moneda {$moneda}."),
                    "usuario_id" => $usuario,
                    "estacion_id" => $agencia,
                    "bono" => $deBono[$i],
                    "importeTotal" => Traduccion::quetzales($importes[$i]),
                    "fecha" => new \DateTimeImmutable(),
                ]);
                $descuento[$deBono[$i] ? "bono" : "saldo"] += $importes[$i];
            }
            if ($descuento["saldo"] + $descuento["bono"] > 0) {
                $this->legado->ejecutar(
                    "UPDATE estacion SET agencia_saldo = agencia_saldo - CAST(:saldo AS DECIMAL(10, 2)),
                            agencia_bonificacion = agencia_bonificacion - CAST(:bono AS DECIMAL(10, 2))
                      WHERE id = :id",
                    ["saldo" => Traduccion::quetzales($descuento["saldo"]), "bono" => Traduccion::quetzales($descuento["bono"]), "id" => $agencia],
                );
            }
        }

        return $vouchers;
    }

    /**
     * Anula el voucher de agencia de un boleto que se anula y devuelve el
     * importe a la bolsa de la que salió (saldo o bonificación), como el
     * legado. Uno ya anulado no se toca: repetirlo no devuelve dos veces.
     *
     * @param ?int $reintegro lo devuelto aquí; sin él, el importe del voucher
     */
    private function anularVoucher(int $voucher, ?int $usuario, ?int $reintegro): void
    {
        $v = $this->legado->fila(
            "SELECT estacion_id, bono, importeTotal FROM boleto_voucher_agencia WITH (UPDLOCK) WHERE id = :id AND fecha_anulacion IS NULL",
            ["id" => $voucher],
        );
        if ($v === null) {
            return;
        }
        $this->legado->ejecutar(
            "UPDATE boleto_voucher_agencia SET fecha_anulacion = GETDATE(), usuario_anulacion_id = :usuario WHERE id = :id",
            ["usuario" => $usuario, "id" => $voucher],
        );
        $importe = $reintegro ?? Traduccion::centavos($v["importeTotal"]);
        if ($importe > 0) {
            $bolsa = (bool) (int) $v["bono"] ? "agencia_bonificacion" : "agencia_saldo";
            $this->legado->ejecutar(
                "UPDATE estacion SET {$bolsa} = {$bolsa} + CAST(:importe AS DECIMAL(10, 2)) WHERE id = :id",
                ["importe" => Traduccion::quetzales($importe), "id" => $v["estacion_id"]],
            );
        }
    }

    /** Código ISO de una moneda de aquí (los ids son los del legado); sin ella, quetzales. */
    private function sigla(?int $moneda): string
    {
        $sigla = $moneda === null ? false : $this->db->fetchOne("SELECT sigla FROM moneda WHERE id = :id", ["id" => $moneda]);

        return is_string($sigla) && strlen($sigla) === 3 ? strtoupper($sigla) : "GTQ";
    }

    /**
     * Asientos de la salida del legado por número (`bus_asiento` del tipo de
     * bus de la salida), si están libres. Bloquea lo leído hasta el commit:
     * otra venta de FDN espera y la del legado también.
     *
     * @param list<int>    $numeros
     * @param list<string> $excepto boletos del legado que no cuentan (se están liberando)
     *
     * @return array<int, int> número → `bus_asiento.id`
     *
     * @throws AsientosNoDisponibles
     */
    private function asientosLibres(int $salida, array $numeros, array $excepto = []): array
    {
        $tipoBus = $this->legado->valor("SELECT tipo_bus_id FROM salida WITH (UPDLOCK) WHERE id = :id", ["id" => $salida])
            ?? throw new \RuntimeException("La salida {$salida} no está en el legado.");
        $enLista = implode(",", array_map("intval", $numeros));
        $asientos = [];
        foreach ($this->legado->filas(
            "SELECT id, numero FROM bus_asiento WHERE tipoBus_id = :tipo AND numero IN ({$enLista})",
            ["tipo" => $tipoBus],
        ) as $a) {
            $asientos[(int) $a["numero"]] = (int) $a["id"];
        }
        $faltan = array_diff($numeros, array_keys($asientos));
        if ($faltan !== []) {
            throw new \RuntimeException(sprintf("La salida %d del legado no tiene los asientos %s.", $salida, implode(", ", $faltan)));
        }

        $ocupan = implode(",", Traduccion::OCUPAN_LEGADO);
        $fuera = implode(",", array_map("intval", [0, ...$excepto]));
        $ocupados = array_map("intval", array_column($this->legado->filas(
            "SELECT ba.numero FROM boleto b WITH (UPDLOCK, HOLDLOCK)
               JOIN bus_asiento ba ON ba.id = b.asiento_bus_id
              WHERE b.salida_id = :salida AND b.estado_id IN ({$ocupan}) AND ba.numero IN ({$enLista}) AND b.id NOT IN ({$fuera})
             UNION
             SELECT ba.numero FROM reservacion r WITH (UPDLOCK, HOLDLOCK)
               JOIN bus_asiento ba ON ba.id = r.asiento_bus_id
              WHERE r.salida_id = :salida2 AND r.estado_id = :vigente AND ba.numero IN ({$enLista})",
            ["salida" => $salida, "salida2" => $salida, "vigente" => Traduccion::RESERVACION_VIGENTE],
        ), "numero"));
        if ($ocupados !== []) {
            throw AsientosNoDisponibles::numeros(array_values(array_unique($ocupados)));
        }

        return $asientos;
    }

    /** @param ?int $voucher su `boleto_voucher_agencia` si lo cobró una agencia (el legado lo exige a esos boletos) */
    private function insertarBoleto(BoletoParaLegado $b, int $asientoBus, ?int $voucher = null): int
    {
        $usuario = $this->usuario($b->usuario);
        $precio = Traduccion::quetzales($b->precio);
        $moneda = $b->moneda ?? Traduccion::GTQ;
        // El legado exige tarifa y tipo de cambio a todo boleto que no sea cortesía
        // (sin ellos no deja anularlo ni editarlo); la cortesía no puede tenerlos.
        $cortesia = $b->tipoDocumento === Traduccion::DOCUMENTO_CORTESIA;
        $datos = [
            "identificador_web" => Traduccion::PREFIJO . $b->clave,
            "asiento_bus_id" => $asientoBus,
            "revendidoEnEstacion" => false,
            "revendidoEnCamino" => false,
            "reasignado_id" => $b->reasignadoDe,
            "cliente_documento" => $this->cliente($b->comprador),
            "cliente_boleto" => $this->cliente($b->pasajero),
            "salida_id" => $b->salidaLegado,
            "tipo_pago_id" => $b->tipoPago,
            "estacion_origen_id" => $b->origen,
            "estacion_destino_id" => $b->destino,
            "tipo_documento_id" => $b->tipoDocumento,
            "precioCalculadoMonedaBase" => $precio,
            "precioCalculado" => $precio,
            "moneda_id" => $moneda,
            "tarifa_id" => $cortesia ? null : $this->tarifa($b->salidaLegado, $asientoBus, $b->origen, $b->destino),
            "tipo_cambio_id" => $cortesia ? null : $this->tipoCambio($moneda),
            "estado_id" => $b->estado,
            "observacion" => mb_substr(trim("Vendido en FDN. " . ($b->observacion ?? "")), 0, 255),
            "estacion_creacion_id" => $b->estacion,
            "fecha_creacion" => new \DateTimeImmutable(),
            "usuario_creacion_id" => $usuario,
        ];
        if ($voucher !== null) {
            $datos["voucher_agencia_id"] = $voucher;
        }
        $id = $this->legado->insertar("boleto", $datos);
        $this->bitacoraBoleto($id, $b->estado, $usuario, "Emitido en FDN.");
        if ($b->tipoDocumento === Traduccion::DOCUMENTO_FACTURA && $b->reasignadoDe === null) {
            $this->facturaPendiente($id, $b->salidaLegado, $b->estacion, $b->usuario, $moneda);
        }

        return $id;
    }

    /**
     * El legado exige factura a todo boleto por factura que no sea una
     * reasignación (`Boleto::validacionesGenerales`: sin ella no deja iniciar
     * la salida). Como la página vieja, el boleto se escribe con su
     * `factura_generada` desde el principio: aquí sin DTE ni importe
     * (`Traduccion::FACTURA_PENDIENTE`); `facturaDeVenta` la rellena cuando
     * se certifica. Sin serie, tipo de cambio o usuario en el legado, nada.
     *
     * @param ?int $usuario usuario de aquí (o, si ya es del legado, el mismo id)
     */
    private function facturaPendiente(int $boleto, int $salida, ?int $estacion, ?int $usuario, int $moneda): void
    {
        $fg = $this->facturaGenerada([
            "estacion_id" => $estacion,
            "agencia_id" => null,
            "empresa_id" => $this->legado->valor("SELECT empresa_id FROM salida WHERE id = :id", ["id" => $salida]),
            "usuario_id" => $usuario,
            "moneda_id" => $moneda,
            "referencia_pago" => null,
            "uuid" => null,
            "dte" => null,
            "serie" => null,
            "fecha_certificacion" => null,
        ], Traduccion::SERVICIO_BOLETO, 0, Traduccion::FACTURA_PENDIENTE);
        if ($fg !== null) {
            $this->legado->ejecutar("UPDATE boleto SET factura_generada_id = :fg WHERE id = :id", ["fg" => $fg, "id" => $boleto]);
        }
    }

    /**
     * Lo que el legado espera de un boleto de la página (como los de la
     * página vieja): `pagina_web_reserva_id` con el id del boleto de aquí
     * (el legado marca su asiento como de la página y no le exige cliente
     * detallado), tarjeta de crédito si no tiene tipo de pago, por factura
     * y, si no la tiene, su factura pendiente. Repetirlo no cambia nada.
     */
    public function boletoWeb(string $legacyId, int $boletoId): void
    {
        $this->legado->transaccion(function () use ($legacyId, $boletoId): void {
            $this->legado->ejecutar(
                "UPDATE boleto SET pagina_web_reserva_id = :fdn, tipo_pago_id = COALESCE(tipo_pago_id, :tarjeta), tipo_documento_id = :factura
                  WHERE id = :id AND tipo_documento_id IN (:factura2, :internet)
                    AND (pagina_web_reserva_id IS NULL OR pagina_web_reserva_id <> :fdn2 OR tipo_pago_id IS NULL OR tipo_documento_id <> :factura3)",
                [
                    "fdn" => $boletoId,
                    "fdn2" => $boletoId,
                    "tarjeta" => Traduccion::TIPO_PAGO_TARJETA_CREDITO,
                    "factura" => Traduccion::DOCUMENTO_FACTURA,
                    "factura2" => Traduccion::DOCUMENTO_FACTURA,
                    "factura3" => Traduccion::DOCUMENTO_FACTURA,
                    "internet" => self::DOCUMENTO_VOUCHER_INTERNET,
                    "id" => $legacyId,
                ],
            );
            $b = $this->legado->fila(
                "SELECT salida_id, estacion_creacion_id, usuario_creacion_id, moneda_id FROM boleto WITH (UPDLOCK)
                  WHERE id = :id AND factura_generada_id IS NULL AND reasignado_id IS NULL AND tipo_documento_id = :factura",
                ["id" => $legacyId, "factura" => Traduccion::DOCUMENTO_FACTURA],
            );
            if ($b !== null) {
                $this->facturaPendiente(
                    (int) $legacyId,
                    (int) $b["salida_id"],
                    $b["estacion_creacion_id"] === null ? null : (int) $b["estacion_creacion_id"],
                    $b["usuario_creacion_id"] === null ? null : (int) $b["usuario_creacion_id"],
                    (int) ($b["moneda_id"] ?? Traduccion::GTQ),
                );
            }
        });
    }

    /**
     * La tarifa del legado para el tramo, como la busca él al vender
     * (`TarifaBoletoRepository::getTarifaBoleto`): origen, destino, clase del
     * asiento, clase del bus del itinerario (o, sin tarifa para ella, la del
     * bus de la salida), hora de la salida y la vigente hoy.
     */
    private function tarifa(int $salida, int $asientoBus, int $origen, int $destino): ?int
    {
        $id = $this->legado->valor(
            "SELECT TOP 1 t.id
               FROM salida s
               JOIN bus_tipo ts ON ts.id = s.tipo_bus_id
               LEFT JOIN itineario i ON i.id = s.itinerario_id
               LEFT JOIN bus_tipo ti ON ti.id = i.tipo_bus_id
               JOIN bus_asiento a ON a.id = :asiento
               JOIN tarifas_boleto t ON t.estacion_origen_id = :origen AND t.estacion_destino_id = :destino
                AND t.clase_asiento_id = a.clase_id
                AND t.clase_bus_id IN (COALESCE(ti.clase_id, ts.clase_id), ts.clase_id)
                AND (t.horaInicialSalida IS NULL OR t.horaInicialSalida <= CAST(s.fecha AS time))
                AND (t.horaFinalSalida IS NULL OR t.horaFinalSalida >= CAST(s.fecha AS time))
                AND t.fechaEfectividad <= GETDATE()
              WHERE s.id = :salida
              ORDER BY CASE WHEN t.clase_bus_id = COALESCE(ti.clase_id, ts.clase_id) THEN 0 ELSE 1 END, t.fechaEfectividad DESC, t.id DESC",
            ["asiento" => $asientoBus, "origen" => $origen, "destino" => $destino, "salida" => $salida],
        );

        return $id === null ? null : (int) $id;
    }

    private function tipoCambio(int $moneda): ?int
    {
        $id = $this->legado->valor("SELECT TOP 1 id FROM tipo_cambio WHERE moneda_id = :m ORDER BY fecha DESC, id DESC", ["m" => $moneda]);

        return $id === null ? null : (int) $id;
    }

    /** El pasajero del boleto, si cambió aquí. */
    public function pasajero(string $legacyId, int $cliente): void
    {
        $legado = $this->cliente($cliente);
        $this->legado->ejecutar(
            "UPDATE boleto SET cliente_boleto = :c, fecha_actualizacion = GETDATE() WHERE id = :id AND cliente_boleto <> :c2",
            ["c" => $legado, "c2" => $legado, "id" => $legacyId],
        );
    }

    private function bitacoraBoleto(int $boleto, int $estado, ?int $usuario, string $descripcion): void
    {
        $this->legado->insertar("boleto_bitacora", [
            "boleto_id" => $boleto,
            "fecha" => new \DateTimeImmutable(),
            "estado_id" => $estado,
            "usuario_id" => $usuario,
            "descripcion" => mb_substr($descripcion, 0, 255),
        ]);
    }

    // ─── Factura de una venta ──────────────────────────────────────

    /**
     * Lleva al legado la factura electrónica de una venta como él arma la
     * suya (`FacturaParaLegado`): una `factura_generada` por boleto con el
     * UUID, la serie y el número del DTE, el total solo en la del portador y
     * `boletos_ticket` si son varios; las de un DTE anulado aquí, anuladas.
     * Con la serie de la estación y la empresa; sin ella, los datos del DTE
     * van en la observación del boleto. Las del certificador simulado no se
     * llevan. En una transacción, con los boletos bloqueados allá.
     *
     * @return int filas del legado escritas
     */
    public function facturaDeVenta(int $ventaId): int
    {
        $datos = $this->datosFactura($ventaId);
        if ($datos === null) {
            return 0;
        }

        return $this->legado->transaccion(fn(): int => $this->aplicarFactura($this->planFactura($datos, true), $datos["venta"]));
    }

    /** Si a la factura de la venta le falta algo en el legado (la conciliación); no escribe. */
    public function facturaPorCuadrar(int $ventaId): bool
    {
        $datos = $this->datosFactura($ventaId);

        return $datos !== null && !$this->planFactura($datos, false)->vacio();
    }

    /**
     * La venta, su factura vigente y sus boletos que están en el legado
     * (id allá → si la factura los cubre: ni anulados ni reasignados).
     *
     * @return ?array{venta: array<string, mixed>, boletos: array<int, bool>}
     */
    private function datosFactura(int $ventaId): ?array
    {
        $venta = $this->db->fetchAssociative(
            "SELECT v.id, v.estacion_id, v.agencia_id, v.usuario_id, v.moneda_id, v.referencia_pago,
                    f.uuid, f.serie, f.dte, f.fecha_certificacion, f.total_monto, f.anulada_en, f.certificador_nit, s.empresa_id
               FROM boleto_venta v
               LEFT JOIN factura f ON f.id = v.factura_id
               LEFT JOIN LATERAL (SELECT salida_id FROM boleto_asiento WHERE boleto_venta_id = v.id LIMIT 1) b ON true
               LEFT JOIN salida s ON s.id = b.salida_id
              WHERE v.id = :id",
            ["id" => $ventaId],
        );
        // Un DTE del certificador simulado (desarrollo) no es una factura: al legado no va.
        if ($venta === false || $venta["certificador_nit"] === CertificadorSimulado::NIT) {
            return null;
        }
        $sinCobro = [EstadoBoletoAsiento::ANULADO->value, EstadoBoletoAsiento::REASIGNADO->value];
        $boletos = [];
        foreach ($this->db->fetchAllKeyValue(
            "SELECT legacy_id, estado FROM boleto_asiento WHERE boleto_venta_id = :id AND legacy_id IS NOT NULL",
            ["id" => $ventaId],
        ) as $legado => $estado) {
            $boletos[(int) $legado] = !in_array($estado, $sinCobro, true);
        }

        return $boletos === [] ? null : ["venta" => $venta, "boletos" => $boletos];
    }

    /** @param array{venta: array<string, mixed>, boletos: array<int, bool>} $datos */
    private function planFactura(array $datos, bool $bloquear): FacturaParaLegado
    {
        $ids = implode(",", array_map("intval", array_keys($datos["boletos"])));
        $alla = [];
        foreach ($this->legado->filas(
            "SELECT b.id, b.factura_generada_id AS fg_id, fg.sAutorizacionUUIDsat AS uuid, fg.importeTotal AS importe,
                    CASE WHEN fg.fecha_anulacion IS NULL THEN 0 ELSE 1 END AS anulada,
                    CASE WHEN fg.observacion = :pendiente THEN 1 ELSE 0 END AS pendiente
               FROM boleto b" . ($bloquear ? " WITH (UPDLOCK)" : "") . "
               LEFT JOIN factura_generada fg ON fg.id = b.factura_generada_id
              WHERE b.id IN ({$ids})",
            ["pendiente" => Traduccion::FACTURA_PENDIENTE],
        ) as $f) {
            $alla[(int) $f["id"]] = [
                "fg" => $f["fg_id"] === null ? null : (int) $f["fg_id"],
                "uuid" => FacturaParaLegado::uuid($f["uuid"]),
                "importe" => (int) round(((float) $f["importe"]) * 100),
                "anulada" => (bool) $f["anulada"],
                "pendiente" => (bool) $f["pendiente"],
            ];
        }

        $venta = $datos["venta"];
        $uuids = array_values(array_unique(array_filter([...array_column($alla, "uuid"), FacturaParaLegado::uuid($venta["uuid"])])));
        $anuladas = $uuids === [] ? [] : $this->db->fetchAllKeyValue(
            "SELECT uuid, anulada_en FROM factura WHERE uuid IN (:uuids) AND anulada_en IS NOT NULL",
            ["uuids" => $uuids],
            ["uuids" => ArrayParameterType::STRING],
        );
        // El ticket se busca por su portador, que puede ser cualquiera de los boletos de la venta.
        $ticket = null;
        if (count($datos["boletos"]) > 1) {
            $fila = $this->legado->fila("SELECT TOP 1 id, identificador_ticket, boletos FROM boletos_ticket WHERE identificador_ticket IN ({$ids}) ORDER BY id DESC");
            if ($fila !== null) {
                $ticket = ["id" => (int) $fila["id"], "identificador" => (int) $fila["identificador_ticket"], "boletos" => FacturaParaLegado::boletosDeTicket($fila["boletos"])];
            }
        }

        return FacturaParaLegado::calcular(
            array_keys(array_filter($datos["boletos"])),
            $alla,
            $venta["uuid"] !== null && $venta["anulada_en"] === null ? ["uuid" => (string) $venta["uuid"], "total" => (int) $venta["total_monto"]] : null,
            array_combine(array_map(static fn($u) => (string) FacturaParaLegado::uuid($u), array_keys($anuladas)), array_map("strval", $anuladas)),
            $ticket,
        );
    }

    /** @param array<string, mixed> $venta datos de la venta y su factura vigente */
    private function aplicarFactura(FacturaParaLegado $plan, array $venta): int
    {
        $n = 0;
        $usuario = $this->usuario($venta["usuario_id"] === null ? null : (int) $venta["usuario_id"]);
        foreach ($plan->anular as $fg => $en) {
            $this->legado->ejecutar(
                "UPDATE factura_generada SET fecha_anulacion = COALESCE(fecha_anulacion, :en), usuario_anulacion_id = COALESCE(usuario_anulacion_id, :usuario) WHERE id = :id",
                ["en" => new \DateTimeImmutable($en), "usuario" => $usuario, "id" => $fg],
            );
            $n++;
        }
        foreach ($plan->crear as $boleto => $importe) {
            $fg = $this->facturaGenerada($venta, Traduccion::SERVICIO_BOLETO, $importe);
            if ($fg === null) {
                $uuid = strtoupper((string) $venta["uuid"]);
                $this->legado->ejecutar(
                    "UPDATE boleto SET observacion = LEFT(CONCAT(observacion, :nota), 255) WHERE id = :id AND CHARINDEX(:uuid, COALESCE(observacion, '')) = 0",
                    ["nota" => sprintf(" Factura FEL %s serie %s número %s.", $uuid, $venta["serie"], $venta["dte"]), "uuid" => $uuid, "id" => $boleto],
                );
            } else {
                $this->legado->ejecutar("UPDATE boleto SET factura_generada_id = :fg WHERE id = :id", ["fg" => $fg, "id" => $boleto]);
            }
            $n++;
        }
        foreach ($plan->rellenar as $fg => $importe) {
            $this->legado->ejecutar(
                "UPDATE factura_generada SET importeTotal = :importe, fecha = :fecha, autorizacionTarjeta = :tarjeta, observacion = :observacion,
                        sAutorizacionUUIDsat = :uuid, sNumeroDTEsat = :dte, sSerieDTEsat = :serie, sFechaCertificaDTEsat = :certificada
                  WHERE id = :id AND fecha_anulacion IS NULL",
                [
                    "importe" => Traduccion::quetzales($importe),
                    "fecha" => new \DateTimeImmutable((string) ($venta["fecha_certificacion"] ?? "now")),
                    "tarjeta" => $venta["referencia_pago"] === null ? null : mb_substr((string) $venta["referencia_pago"], 0, 20),
                    "observacion" => "Certificada en FDN.",
                    "uuid" => strtoupper((string) $venta["uuid"]),
                    "dte" => $venta["dte"],
                    "serie" => $venta["serie"],
                    "certificada" => $venta["fecha_certificacion"] === null ? null : new \DateTimeImmutable((string) $venta["fecha_certificacion"]),
                    "id" => $fg,
                ],
            );
            $n++;
        }
        foreach ($plan->importes as $fg => $importe) {
            $this->legado->ejecutar("UPDATE factura_generada SET importeTotal = :importe WHERE id = :id", ["importe" => Traduccion::quetzales($importe), "id" => $fg]);
            $n++;
        }
        if ($plan->ticket !== null) {
            $boletos = FacturaParaLegado::serializarBoletos($plan->ticket["boletos"]);
            if ($plan->ticket["id"] === null) {
                $this->legado->insertar("boletos_ticket", [
                    "identificador_ticket" => $plan->ticket["identificador"],
                    "boletos" => $boletos,
                    "fecha_creacion" => new \DateTimeImmutable(),
                ]);
            } else {
                $this->legado->ejecutar(
                    "UPDATE boletos_ticket SET identificador_ticket = :portador, boletos = :boletos WHERE id = :id",
                    ["portador" => $plan->ticket["identificador"], "boletos" => $boletos, "id" => $plan->ticket["id"]],
                );
            }
            $n++;
        }

        return $n;
    }

    /**
     * Una fila de `factura_generada` del DTE de la venta, por `$importe`
     * (centavos). Null si el legado no tiene con qué: serie de la empresa,
     * tipo de cambio o usuario.
     *
     * @param array<string, mixed> $f datos de la venta y su factura
     */
    private function facturaGenerada(array $f, int $servicio, int $importe, string $observacion = "Certificada en FDN."): ?int
    {
        $estacion = $f["estacion_id"] ?? $f["agencia_id"] ?? null;
        $serie = $this->legado->valor(
            "SELECT TOP 1 id FROM factura WHERE empresa_id = :empresa AND servicio_estacion_id = :servicio AND activo = 1
              ORDER BY CASE WHEN estacion_id = :estacion THEN 0 ELSE 1 END, id DESC",
            ["empresa" => $f["empresa_id"] ?? 0, "servicio" => $servicio, "estacion" => $estacion ?? 0],
        );
        $tipoCambio = $this->legado->valor("SELECT TOP 1 id FROM tipo_cambio WHERE moneda_id = :m ORDER BY fecha DESC, id DESC", ["m" => Traduccion::GTQ]);
        $usuario = $this->usuario($f["usuario_id"] === null ? null : (int) $f["usuario_id"]);
        $estacionFactura = $estacion ?? $this->legado->valor("SELECT estacion_id FROM factura WHERE id = :id", ["id" => $serie]);
        if ($serie === null || $tipoCambio === null || $usuario === null || $estacionFactura === null) {
            return null;
        }

        return $this->legado->insertar("factura_generada", [
            "factura_id" => $serie,
            "servicio_estacion_id" => $servicio,
            "moneda_id" => $f["moneda_id"] ?? Traduccion::GTQ,
            "tipo_cambio_id" => $tipoCambio,
            "importeTotal" => Traduccion::quetzales($importe),
            "fecha" => new \DateTimeImmutable((string) ($f["fecha_certificacion"] ?? "now")),
            "autorizacionTarjeta" => $f["referencia_pago"] === null ? null : mb_substr((string) $f["referencia_pago"], 0, 20),
            "usuario_id" => $usuario,
            "estacion_id" => $estacionFactura,
            "observacion" => $observacion,
            "fecha_creacion" => new \DateTimeImmutable(),
            "sAutorizacionUUIDsat" => $f["uuid"] === null ? null : strtoupper((string) $f["uuid"]),
            "sNumeroDTEsat" => $f["dte"],
            "sSerieDTEsat" => $f["serie"],
            "sFechaCertificaDTEsat" => $f["fecha_certificacion"] === null ? null : new \DateTimeImmutable((string) $f["fecha_certificacion"]),
        ]);
    }

    // ─── Clientes y usuarios ───────────────────────────────────────

    /**
     * Id en el legado de un cliente de aquí: es el mismo (ADR-042). Uno creado
     * con la sincronización apagada aún no tiene el suyo: su id puede ser
     * allá el de otra persona.
     */
    public function cliente(int $id): int
    {
        if ($this->db->fetchOne("SELECT 1 FROM sync_cliente_local WHERE cliente_id = :id", ["id" => $id]) !== false) {
            throw new \RuntimeException("El cliente {$id} todavía no se ha llevado al legado.");
        }
        if ($this->legado->valor("SELECT 1 FROM cliente WHERE id = :id", ["id" => $id]) === null) {
            throw new \RuntimeException("El cliente {$id} no existe en el legado.");
        }

        return $id;
    }

    /**
     * Crea el cliente en el legado y devuelve su id, que es el que tendrá
     * aquí. Si el índice único del legado (NIT, nombre y documento, los tres
     * con valor) ya tiene esa persona, devuelve la que está.
     *
     * @param array<string, mixed> $datos columnas de `cliente` del legado (`datosDeFila`)
     */
    public function altaCliente(array $datos): int
    {
        if ($datos["dpi"] !== null) {
            $existente = $this->legado->valor(
                "SELECT TOP 1 id FROM cliente WHERE nit = :nit AND nombre = :nombre AND dpi = :dpi",
                ["nit" => $datos["nit"], "nombre" => $datos["nombre"], "dpi" => $datos["dpi"]],
            );
            if ($existente !== null) {
                return (int) $existente;
            }
        }

        return $this->legado->insertar("cliente", $datos + [
            "detallado" => true,
            "fecha_creacion" => new \DateTimeImmutable(),
            "nitCreacionCopia" => $datos["nit"],
            "nombreCreacionCopia" => $datos["nombre"],
        ]);
    }

    /** Lleva al legado los datos de un cliente que se editó aquí. */
    public function actualizarCliente(int $id): void
    {
        $legado = $this->cliente($id);
        $datos = $this->datosCliente($id);
        $sets = implode(", ", array_map(static fn(string $c) => "[{$c}] = :{$c}", array_keys($datos)));
        $this->legado->ejecutar("UPDATE cliente SET {$sets} WHERE id = :id", $datos + ["id" => $legado]);
    }

    /** @return array<string, mixed> columnas de `cliente` del legado */
    private function datosCliente(int $id): array
    {
        return self::datosDeFila($this->db->fetchAssociative(
            "SELECT nombre, apellido, nit, email, telefono, direccion, numero_documento, tipo_documento_id, nacionalidad_id FROM cliente WHERE id = :id",
            ["id" => $id],
        ) ?: throw new \RuntimeException("El cliente {$id} no existe."));
    }

    /**
     * @param array<string, mixed> $c columnas de `cliente` de aquí
     *
     * @return array<string, mixed> columnas de `cliente` del legado
     */
    public static function datosDeFila(array $c): array
    {
        $dpi = trim((string) $c["numero_documento"]);

        return Traduccion::nombreCliente($c["nombre"], $c["apellido"]) + [
            "nit" => Traduccion::nit($c["nit"]),
            "dpi" => $dpi === "" ? null : mb_substr($dpi, 0, 40),
            "correo" => $c["email"] === null ? null : mb_substr((string) $c["email"], 0, 40),
            "telefono" => $c["telefono"] === null ? null : mb_substr((string) $c["telefono"], 0, 21),
            "direccion" => $c["direccion"] === null ? null : mb_substr((string) $c["direccion"], 0, 150),
            "tipo_documento_id" => $c["tipo_documento_id"],
            "nacionalidad_id" => $c["nacionalidad_id"],
        ];
    }

    /**
     * Usuario del legado: el mismo id si existe allá (los migrados); si no,
     * el de respaldo configurado (puede ser null: el legado lo admite en boletos).
     */
    public function usuario(?int $id): ?int
    {
        if ($id === null) {
            return $this->usuarioRespaldo;
        }
        if (!array_key_exists($id, $this->usuarios)) {
            $this->usuarios[$id] = $this->legado->valor("SELECT 1 FROM custom_user WHERE id = :id", ["id" => $id]) !== null ? $id : null;
        }

        return $this->usuarios[$id] ?? $this->usuarioRespaldo;
    }

    // ─── Encomiendas ───────────────────────────────────────────────

    /**
     * Crea o pone al día la encomienda en el legado: una sola fila con todos
     * sus bultos (allá es un artículo por encomienda), su ruta y un evento
     * en su bitácora por cada cambio de estado. Devuelve su id allá.
     */
    public function encomienda(int $id): int
    {
        $e = $this->db->fetchAssociative(
            "SELECT e.*, r.legacy_id AS ruta_legado, s.legacy_id AS salida_legado, b.legacy_id AS boleto_legado
               FROM encomienda e
               LEFT JOIN ruta r ON r.id = e.ruta_id
               LEFT JOIN salida s ON s.id = e.salida_id
               LEFT JOIN boleto_asiento b ON b.id = e.boleto_id
              WHERE e.id = :id",
            ["id" => $id],
        ) ?: throw new \RuntimeException("La encomienda {$id} no existe.");

        return $this->legado->transaccion(function () use ($e): int {
            $legado = $e["legacy_id"] !== null ? (int) $e["legacy_id"] : null;
            if ($legado === null) {
                $legado = $this->insertarEncomienda($e);
                $this->db->executeStatement("UPDATE encomienda SET legacy_id = :l WHERE id = :id", ["l" => (string) $legado, "id" => $e["id"]]);
            }
            $this->estadoEncomienda($legado, $e);

            return $legado;
        });
    }

    /** @param array<string, mixed> $e fila de `encomienda` con la ruta, la salida y el boleto del legado */
    private function insertarEncomienda(array $e): int
    {
        if ($e["ruta_legado"] === null) {
            throw new \RuntimeException("La ruta de la encomienda {$e["id"]} no existe en el legado.");
        }
        $articulos = $this->db->fetchAllAssociative(
            "SELECT a.*, es.legacy_id AS especial_legado FROM encomienda_articulo a
               LEFT JOIN encomienda_especial es ON es.id = a.especial_id
              WHERE a.encomienda_id = :id ORDER BY a.id",
            ["id" => $e["id"]],
        );
        $primero = $articulos[0] ?? [];
        $unEspecial = count($articulos) === 1 && ($primero["especial_legado"] ?? null) !== null;
        $modalidad = ModalidadEncomienda::from((string) $e["modalidad"]);
        $usuario = $this->usuario($e["usuario_id"] === null ? null : (int) $e["usuario_id"])
            ?? throw new \RuntimeException("El legado exige un usuario: configure SINCRONIZACION_USUARIO_LEGADO.");
        $total = Traduccion::quetzales($modalidad === ModalidadEncomienda::INTERNA ? 0 : $e["total_monto"]);
        $descripcion = implode("; ", array_filter(array_map(
            static fn(array $a) => trim(sprintf("%d × %s", $a["cantidad"], $a["descripcion"] ?? $a["tipo"])),
            $articulos,
        )));

        $legado = $this->legado->insertar("encomienda", [
            "identificador_web" => Traduccion::PREFIJO . "encomienda:" . $e["id"],
            "cantidad" => max(1, array_sum(array_column($articulos, "cantidad"))),
            "tipo_encomienda_id" => Traduccion::tipoEncomienda($unEspecial ? (string) $primero["especial_legado"] : null),
            "tipo_encomienda_especial_id" => $unEspecial ? $primero["especial_legado"] : null,
            "ruta_codigo" => $e["ruta_legado"],
            "peso" => !$unEspecial && isset($primero["peso"]) ? (int) round((float) $primero["peso"]) : null,
            "alto" => !$unEspecial ? ($primero["alto"] ?? null) : null,
            "ancho" => !$unEspecial ? ($primero["ancho"] ?? null) : null,
            "profundidad" => !$unEspecial ? ($primero["largo"] ?? null) : null,
            "descripcion" => $descripcion === "" ? null : $descripcion,
            "cliente_remitente" => $this->cliente((int) $e["remitente_id"]),
            "cliente_destinatario" => $this->cliente((int) ($e["destinatario_id"] ?? $e["remitente_id"])),
            "cliente_documento" => $e["cliente_factura_id"] === null ? null : $this->cliente((int) $e["cliente_factura_id"]),
            "estacion_origen_id" => $e["origen_id"],
            "estacion_destino_id" => $e["destino_id"],
            "tipo_documento_id" => Traduccion::tipoDocumentoEncomienda($modalidad),
            "precioCalculadoMonedaBase" => $total,
            "precioCalculado" => $total,
            "moneda_id" => $e["moneda_id"] ?? Traduccion::GTQ,
            "tipo_pago_id" => $e["tipo_pago_id"],
            "por_cobrar_sin_facturar" => $modalidad === ModalidadEncomienda::POR_COBRAR,
            "codigo" => "FDN" . $e["id"],
            "observacion" => mb_substr(trim("Recibida en FDN. " . ($e["observacion"] ?? "")), 0, 4000),
            "primera_salida_id" => $e["salida_legado"],
            "boleto_id" => $e["boleto_legado"],
            "empresa_id" => $e["empresa_id"],
            "estacion_creacion_id" => $e["estacion_id"] ?? $e["origen_id"],
            "fecha_creacion" => new \DateTimeImmutable((string) $e["creada"]),
            "usuario_creacion_id" => $usuario,
        ]);
        $this->legado->insertar("encomienda_ruta", [
            "encomienda_id" => $legado,
            "posicion" => 1,
            "ruta_codigo" => $e["ruta_legado"],
            "estacion" => $e["destino_id"],
        ]);
        // La bitácora del legado empieza siempre en recibida.
        $evento = $this->eventoEncomienda($legado, 1, (int) ($e["estacion_id"] ?? $e["origen_id"]), $usuario, null, null);
        $this->marcarEvento((int) $e["id"], EstadoEncomienda::RECIBIDA, $evento);

        return $legado;
    }

    /**
     * Si el estado de aquí no es el del último evento allá, agrega el evento
     * (con la salida en la que va o la estación donde está).
     *
     * @param array<string, mixed> $e
     */
    private function estadoEncomienda(int $legado, array $e): void
    {
        $estado = EstadoEncomienda::from((string) $e["estado"]);
        $codigo = Traduccion::estadoEncomienda($estado);
        $ultimo = $this->legado->valor(
            "SELECT eb.estado_id FROM encomienda en JOIN encomienda_bitacora eb ON eb.id = en.ultima_bitacora_id WHERE en.id = :id",
            ["id" => $legado],
        );
        if ($ultimo !== null && (int) $ultimo === $codigo) {
            return;
        }
        $estacion = $e["ubicacion_id"] ?? ($estado === EstadoEncomienda::ENTREGADA ? $e["destino_id"] : null) ?? $e["estacion_id"] ?? $e["origen_id"];
        $usuario = $this->usuario($e["usuario_id"] === null ? null : (int) $e["usuario_id"])
            ?? throw new \RuntimeException("El legado exige un usuario: configure SINCRONIZACION_USUARIO_LEGADO.");
        $evento = $this->eventoEncomienda(
            $legado,
            $codigo,
            (int) $estacion,
            $usuario,
            $estado->aBordo() || $estado === EstadoEncomienda::DESEMBARCADA ? $e["salida_legado"] : null,
            $estado === EstadoEncomienda::ENTREGADA && $e["receptor_id"] !== null ? $this->cliente((int) $e["receptor_id"]) : null,
        );
        $this->marcarEvento((int) $e["id"], $estado, $evento);
        $this->legado->ejecutar(
            "UPDATE encomienda SET primera_salida_id = COALESCE(primera_salida_id, :salida), transito = :transito,
                    observacion = CASE WHEN :anulada = 1 THEN LEFT(CONCAT(observacion, ' Anulada en FDN: ', :motivo), 4000) ELSE observacion END
              WHERE id = :id",
            [
                "salida" => $e["salida_legado"],
                "transito" => $estado === EstadoEncomienda::TRANSITO,
                "anulada" => $estado === EstadoEncomienda::ANULADA ? 1 : 0,
                "motivo" => (string) ($e["motivo_anulacion"] ?? ""),
                "id" => $legado,
            ],
        );
    }

    private function eventoEncomienda(int $encomienda, int $estado, int $estacion, int $usuario, mixed $salida, ?int $cliente): int
    {
        $evento = $this->legado->insertar("encomienda_bitacora", [
            "encomienda_id" => $encomienda,
            "estacion" => $estacion,
            "fecha" => new \DateTimeImmutable(),
            "estado_id" => $estado,
            "usuario_id" => $usuario,
            "salida_id" => $salida,
            "cliente_id" => $cliente,
        ]);
        $this->legado->ejecutar("UPDATE encomienda SET ultima_bitacora_id = :ev WHERE id = :id", ["ev" => $evento, "id" => $encomienda]);

        return $evento;
    }

    /**
     * Anota en la bitácora de aquí qué evento del legado es el suyo
     * (`detalle.legado`, como lo traído): cuando el legado mueva la
     * encomienda, la importación no lo trae de vuelta como otro.
     */
    private function marcarEvento(int $encomienda, EstadoEncomienda $estado, int $evento): void
    {
        $this->db->executeStatement(
            "UPDATE bitacora SET detalle = (COALESCE(detalle::jsonb, '{}'::jsonb) || jsonb_build_object('legado', CAST(:evento AS text)))::json
              WHERE id = (SELECT id FROM bitacora
                           WHERE entidad = 'encomienda' AND registro_id = :id AND operacion = :operacion AND detalle->>'legado' IS NULL
                           ORDER BY id DESC LIMIT 1)",
            ["evento" => (string) $evento, "id" => $encomienda, "operacion" => OperacionEncomienda::deEstado($estado)->value],
        );
    }
}
