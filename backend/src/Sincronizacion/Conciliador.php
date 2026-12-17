<?php

declare(strict_types=1);

namespace App\Sincronizacion;

use App\Entity\Enum\EstadoBoletoAsiento;
use App\Sincronizacion\Legado\ConexionLegado;
use App\Sincronizacion\Legado\ImportadorLegado;
use App\Sincronizacion\Legado\Importacion\Mapeador;
use App\Sincronizacion\Nuevo\EscritorLegado;
use App\Sincronizacion\Nuevo\Traduccion;
use Doctrine\DBAL\Connection;

/**
 * Compara un día de los dos sistemas (ADR-042): boletos de las salidas de
 * ese día y encomiendas creadas ese día. Es la red de seguridad de la
 * sincronización: lo que se perdió por un fallo se ve aquí.
 *
 * Reparar hace solo lo que no puede equivocarse:
 * - trae del legado lo que falta aquí (la importación no duplica), salvo las
 *   precompras de la página vieja que el legado anuló, que aquí no van;
 * - lleva allá las encomiendas de aquí que no llegaron (por `sync_cambio`);
 * - anula allá los boletos `FDN:` huérfanos: los escribió una venta de aquí
 *   que no se confirmó (el proceso murió entre los dos commits);
 * - vuelve a llevar la factura de las ventas de aquí que allá no cuadra
 *   (`FacturaParaLegado`: filas que faltan, total repetido, ticket).
 * Los estados distintos y los boletos de aquí que faltan allá solo se
 * informan: decidir cuál vale es de una persona.
 *
 * En una instancia «solo traer» (ADR-084) lo `FDN:` es de la principal: falta
 * aquí como cualquier boleto o encomienda del legado y nunca es huérfano.
 *
 * Los usuarios no se sincronizan: se migraron y el legado no crea más. Si
 * crea uno, puede tomar un id que aquí es de otra persona: también se informa.
 */
class Conciliador
{
    /** Un boleto `FDN:` sin pareja más viejo que esto es huérfano (la venta ya terminó o falló). */
    public const MINUTOS_HUERFANO = 10;

    public function __construct(
        private readonly Connection $db,
        private readonly ConexionLegado $legado,
        private readonly ImportadorLegado $importador,
        private readonly EscritorLegado $escritor,
    ) {}

    /**
     * @return array{
     *     boletosFaltanAqui: list<int>, boletosHuerfanosAlla: list<int>, boletosFaltanAlla: list<int>,
     *     estadosDistintos: list<array{legado: int, aqui: int, estadoLegado: int, estadoAqui: string}>,
     *     encomiendasFaltanAqui: list<int>, encomiendasFaltanAlla: list<int>,
     *     facturasPorCuadrar: list<int>, usuariosChocan: list<int>
     * }
     */
    public function comparar(\DateTimeImmutable $dia): array
    {
        $desde = $dia->setTime(0, 0);
        $hasta = $desde->modify("+1 day");

        $alla = [];
        foreach ($this->legado->filas(
            "SELECT b.id, b.estado_id, b.identificador_web, CONVERT(varchar(19), b.fecha_creacion, 120) AS creado,
                    b.pagina_web_reserva_id, ec.tipoEstacion_id AS creacion_tipo,
                    fg.sAutorizacionUUIDsat AS fg_uuid, fg.sNumeroDTEsat AS fg_dte
               FROM boleto b JOIN salida s ON s.id = b.salida_id
               LEFT JOIN estacion ec ON ec.id = b.estacion_creacion_id
               LEFT JOIN factura_generada fg ON fg.id = b.factura_generada_id
              WHERE s.fecha >= :desde AND s.fecha < :hasta",
            ["desde" => $desde, "hasta" => $hasta],
        ) as $b) {
            $alla[(int) $b["id"]] = $b;
        }
        $aqui = [];
        $sinLegado = [];
        foreach ($this->db->fetchAllAssociative(
            "SELECT b.id, b.legacy_id, b.estado, b.boleto_venta_id FROM boleto_asiento b JOIN salida s ON s.id = b.salida_id
              WHERE s.fecha >= :desde AND s.fecha < :hasta AND s.legacy_id IS NOT NULL",
            ["desde" => $desde->format("Y-m-d H:i:s"), "hasta" => $hasta->format("Y-m-d H:i:s")],
        ) as $b) {
            if ($b["legacy_id"] === null) {
                if (!in_array($b["estado"], EstadoBoletoAsiento::liberanAsiento(), true)) {
                    $sinLegado[] = (int) $b["id"];
                }
                continue;
            }
            $aqui[(int) $b["legacy_id"]] = $b;
        }

        // A una instancia que solo trae, lo de la principal (`FDN:`) le falta como cualquier boleto del legado (ADR-084).
        $todoDelLegado = $this->legado->soloTraer;
        $faltanAqui = [];
        $huerfanos = [];
        $estados = [];
        $ventasDeAqui = [];
        $limite = (new \DateTimeImmutable(sprintf("-%d minutes", self::MINUTOS_HUERFANO)))->format("Y-m-d H:i:s");
        foreach ($alla as $id => $b) {
            if (!$todoDelLegado && isset($aqui[$id]) && str_starts_with((string) $b["identificador_web"], Traduccion::PREFIJO) && $aqui[$id]["boleto_venta_id"] !== null) {
                $ventasDeAqui[(int) $aqui[$id]["boleto_venta_id"]] = true;
            }
            if (isset($aqui[$id])) {
                $estadoAqui = EstadoBoletoAsiento::from((string) $aqui[$id]["estado"]);
                if (Traduccion::estadoBoleto($estadoAqui) !== (int) $b["estado_id"]) {
                    $estados[] = ["legado" => $id, "aqui" => (int) $aqui[$id]["id"], "estadoLegado" => (int) $b["estado_id"], "estadoAqui" => $estadoAqui->value];
                }
                continue;
            }
            if ($todoDelLegado || !str_starts_with((string) $b["identificador_web"], Traduccion::PREFIJO)) {
                if (!Mapeador::precompraAnulada($b)) {
                    $faltanAqui[] = $id;
                }
            } elseif (Traduccion::ocupa((int) $b["estado_id"]) && (string) $b["creado"] < $limite) {
                $huerfanos[] = $id;
            }
        }

        $encomiendasAlla = array_map("intval", array_column($this->legado->filas(
            "SELECT id FROM encomienda WHERE fecha_creacion >= :desde AND fecha_creacion < :hasta"
                . ($todoDelLegado ? "" : " AND (identificador_web IS NULL OR identificador_web NOT LIKE 'FDN:%')"),
            ["desde" => $desde, "hasta" => $hasta],
        ), "id"));
        $encomiendasAqui = $this->db->fetchAllAssociative(
            "SELECT id, legacy_id FROM encomienda WHERE creada >= :desde AND creada < :hasta",
            ["desde" => $desde->format("Y-m-d H:i:s"), "hasta" => $hasta->format("Y-m-d H:i:s")],
        );
        $conocidas = array_map("intval", array_filter(array_column(
            $this->db->fetchAllAssociative("SELECT legacy_id FROM encomienda WHERE legacy_id IS NOT NULL AND legacy_id IN (" . (implode(",", array_map(static fn(int $i) => "'{$i}'", $encomiendasAlla)) ?: "NULL") . ")"),
            "legacy_id",
        )));

        return [
            "boletosFaltanAqui" => $faltanAqui,
            "boletosHuerfanosAlla" => $huerfanos,
            "boletosFaltanAlla" => $sinLegado,
            "estadosDistintos" => $estados,
            "encomiendasFaltanAqui" => array_values(array_diff($encomiendasAlla, $conocidas)),
            "encomiendasFaltanAlla" => array_map("intval", array_column(array_filter($encomiendasAqui, static fn(array $e) => $e["legacy_id"] === null), "id")),
            "facturasPorCuadrar" => array_values(array_filter(array_keys($ventasDeAqui), fn(int $venta) => $this->escritor->facturaPorCuadrar($venta))),
            "usuariosChocan" => self::usuariosQueChocan(
                $this->legado->filas("SELECT id, username FROM custom_user"),
                $this->db->fetchAllAssociative("SELECT id, username FROM usuario"),
            ),
        ];
    }

    /**
     * Ids que aquí y en el legado son de usuarios distintos.
     *
     * @param list<array<string, mixed>> $alla
     * @param list<array<string, mixed>> $aqui
     *
     * @return list<int>
     */
    public static function usuariosQueChocan(array $alla, array $aqui): array
    {
        $nombres = array_column($aqui, "username", "id");
        $chocan = array_filter($alla, static fn(array $u) => isset($nombres[$u["id"]]) && mb_strtolower((string) $nombres[$u["id"]]) !== mb_strtolower((string) $u["username"]));

        return array_map("intval", array_column($chocan, "id"));
    }

    /**
     * @param array<string, list<mixed>> $diferencias lo que devolvió `comparar`
     *
     * @return array<string, int> lo que se reparó
     */
    public function reparar(array $diferencias): array
    {
        $hecho = ["boletos_traidos" => 0, "huerfanos_anulados" => 0, "encomiendas_traidas" => 0, "encomiendas_encoladas" => 0, "facturas_cuadradas" => 0, "facturas_fallidas" => 0];
        if ($diferencias["boletosFaltanAqui"] !== []) {
            $salidas = array_map("intval", array_column($this->legado->filas(
                "SELECT DISTINCT salida_id FROM boleto WHERE id IN (" . implode(",", array_map("intval", $diferencias["boletosFaltanAqui"])) . ")",
            ), "salida_id"));
            $this->importador->salidas($salidas);
            $hecho["boletos_traidos"] = count($diferencias["boletosFaltanAqui"]);
        }
        // En modo «solo traer» solo se trae: nada se anula ni se lleva al legado.
        foreach ($this->legado->soloTraer ? [] : $diferencias["boletosHuerfanosAlla"] as $id) {
            $this->escritor->cambiarEstado((string) $id, Traduccion::estadoBoleto(EstadoBoletoAsiento::ANULADO), null, "Venta no confirmada en FDN (conciliación).");
            $hecho["huerfanos_anulados"]++;
        }
        if ($diferencias["encomiendasFaltanAqui"] !== []) {
            $this->importador->encomiendas($diferencias["encomiendasFaltanAqui"]);
            $hecho["encomiendas_traidas"] = count($diferencias["encomiendasFaltanAqui"]);
        }
        foreach ($this->legado->soloTraer ? [] : $diferencias["encomiendasFaltanAlla"] as $id) {
            $this->db->executeStatement("INSERT INTO sync_cambio (entidad, registro_id) VALUES ('encomienda', :id)", ["id" => $id]);
            $hecho["encomiendas_encoladas"]++;
        }
        // Una que falla (sin serie en el legado, conexión caída) no detiene a las demás: queda para la próxima conciliación.
        foreach ($this->legado->soloTraer ? [] : $diferencias["facturasPorCuadrar"] as $venta) {
            try {
                $this->escritor->facturaDeVenta($venta);
                $hecho["facturas_cuadradas"]++;
            } catch (\Throwable) {
                $this->escritor->cerrarConexion();
                $hecho["facturas_fallidas"]++;
            }
        }

        return $hecho;
    }
}
