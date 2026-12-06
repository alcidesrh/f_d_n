<?php

declare(strict_types=1);

namespace App\Salida\Traslado;

use App\Entity\BoletoAsiento;
use App\Entity\Cliente;
use App\Entity\Salida;
use App\Salida\SalidaRechazada;
use Doctrine\ORM\EntityManagerInterface;
use Dompdf\Dompdf;
use Dompdf\Options;
use Psr\Clock\ClockInterface;
use Twig\Environment;

/**
 * Informe en PDF de un traslado de boletos (ADR-079): por cada boleto que
 * cambió, de qué salida, bus y asiento pasó a cuál. Sirve para avisar a cada
 * pasajero su asiento nuevo. Se arma con la bitácora de los boletos
 * (`trasladado` con `detalle.traslado`), así que sale igual siempre que se
 * pida, aunque después haya habido otros cambios.
 */
final class InformeTraslado
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Environment $twig,
        private readonly ClockInterface $reloj,
    ) {}

    /**
     * Los datos del informe.
     *
     * @return array{traslado: string, modo: string, fecha: \DateTimeImmutable, usuario: ?string, salidas: array<int, Salida>, filas: list<array<string, mixed>>}
     *
     * @throws SalidaRechazada si no hay un traslado con ese identificador
     */
    public function datos(string $traslado): array
    {
        $db = $this->em->getConnection();
        $entradas = $db->fetchAllAssociative(
            "SELECT registro_id, fecha, usuario_nombre, detalle FROM bitacora
              WHERE entidad = 'boleto' AND detalle->>'traslado' = :t ORDER BY id",
            ["t" => $traslado],
        );
        if ($entradas === []) {
            throw new SalidaRechazada("No hay un traslado con ese identificador.", "traslado_inexistente", 404);
        }

        /** @var array<int, BoletoAsiento> $boletos */
        $boletos = [];
        foreach ($this->em->createQueryBuilder()
            ->select("b", "t", "o", "d", "c", "v", "vc")
            ->from(BoletoAsiento::class, "b")
            ->join("b.trayecto", "t")
            ->join("t.origen", "o")
            ->join("t.destino", "d")
            ->join("b.boletoVenta", "v")
            ->leftJoin("b.cliente", "c")
            ->leftJoin("v.cliente", "vc")
            ->where("b.id IN (:ids)")
            ->setParameter("ids", array_map(static fn(array $e) => (int) $e["registro_id"], $entradas))
            ->getQuery()
            ->getResult() as $b) {
            $boletos[(int) $b->getId()] = $b;
        }

        $filas = [];
        $salidaIds = [];
        foreach ($entradas as $e) {
            $d = json_decode((string) $e["detalle"], true) ?: [];
            $b = $boletos[(int) $e["registro_id"]] ?? null;
            $cliente = $b?->getCliente() ?? $b?->getBoletoVenta()?->getCliente();
            $salidaIds[] = (int) ($d["deSalida"] ?? 0);
            $salidaIds[] = (int) ($d["aSalida"] ?? 0);
            $filas[] = [
                "boleto" => (int) $e["registro_id"],
                "venta" => $d["venta"] ?? null,
                "pasajero" => $cliente instanceof Cliente ? mb_strtoupper($cliente->getNombreCompleto()) : "—",
                "documento" => $cliente?->getNumeroDocumento(),
                "trayecto" => $b === null ? "—" : sprintf("%s → %s", $b->getTrayecto()->getOrigen()?->getNombre() ?? "?", $b->getTrayecto()->getDestino()?->getNombre() ?? "?"),
                "deSalida" => (int) ($d["deSalida"] ?? 0),
                "aSalida" => (int) ($d["aSalida"] ?? 0),
                "deBus" => $d["deBus"] ?? null,
                "aBus" => $d["aBus"] ?? null,
                "deAsiento" => $d["deAsiento"] ?? null,
                "aAsiento" => $d["aAsiento"] ?? null,
                "cambiaNumero" => ($d["deAsiento"] ?? null) !== ($d["aAsiento"] ?? null),
                "cambiaSalida" => ($d["deSalida"] ?? null) !== ($d["aSalida"] ?? null),
                "modo" => $d["modo"] ?? TrasladoBoletos::MODO_SALIDA,
            ];
        }
        usort($filas, static fn(array $a, array $b) => [$a["deSalida"], $a["deAsiento"], $a["boleto"]] <=> [$b["deSalida"], $b["deAsiento"], $b["boleto"]]);

        /** @var array<int, Salida> $salidas */
        $salidas = [];
        foreach ($this->em->getRepository(Salida::class)->findBy(["id" => array_values(array_unique(array_filter($salidaIds)))], ["fecha" => "ASC"]) as $s) {
            $salidas[(int) $s->getId()] = $s;
        }

        return [
            "traslado" => $traslado,
            "modo" => $filas[0]["modo"],
            "fecha" => new \DateTimeImmutable((string) $entradas[0]["fecha"]),
            "usuario" => $entradas[0]["usuario_nombre"],
            "salidas" => $salidas,
            "filas" => $filas,
        ];
    }

    /**
     * @param array{traslado: string, modo: string, fecha: \DateTimeImmutable, usuario: ?string, salidas: array<int, Salida>, filas: list<array<string, mixed>>} $datos
     */
    public function pdf(array $datos, string $usuario): string
    {
        $html = $this->twig->render("salida/informe_traslado.html.twig", [
            "i" => $datos,
            "cambioDeBus" => $datos["modo"] === TrasladoBoletos::MODO_BUS,
            "cambianNumero" => count(array_filter($datos["filas"], static fn(array $f) => $f["cambiaNumero"])),
            "usuario" => $usuario,
            "generado" => $this->reloj->now()->format("d/m/Y H:i"),
        ]);

        $opciones = new Options();
        $opciones->setIsRemoteEnabled(false);
        $opciones->setDefaultFont("DejaVu Sans");
        $pdf = new Dompdf($opciones);
        $pdf->loadHtml($html, "UTF-8");
        $pdf->setPaper("letter", "portrait");
        $pdf->render();
        $canvas = $pdf->getCanvas();
        $fuente = $pdf->getFontMetrics()->getFont("DejaVu Sans");
        $canvas->page_text($canvas->get_width() - 110, $canvas->get_height() - 26, "Página {PAGE_NUM} de {PAGE_COUNT}", $fuente, 8, [0.42, 0.45, 0.5]);

        return (string) $pdf->output();
    }

    public static function nombreArchivo(string $traslado): string
    {
        return sprintf("traslado_%s.pdf", substr($traslado, 0, 8));
    }
}
