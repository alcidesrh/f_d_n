<?php

declare(strict_types=1);

namespace App\Sincronizacion\Legado;

use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;

/**
 * Las precompras de la página vieja que el legado anuló
 * (`Importacion\Mapeador::precompraAnulada`) no se guardan aquí. Esto borra
 * las que ya llegaron, con su bitácora, por DBAL: no pasa por la
 * sincronización hacia el legado (allá siguen anuladas) ni por el listener de
 * la bitácora.
 *
 * Solo borra una venta que no es más que eso: canal web, traída del legado
 * (sin el token de la página nueva), sin factura, sin encomiendas ni pago,
 * con todos sus boletos anulados y ninguno reasignado a otro.
 */
final class PrecomprasAnuladas
{
    /** Boletos por sentencia al borrar en lote. */
    public const LOTE = 1000;

    private const DESDE = "FROM boleto_asiento b JOIN boleto_venta v ON v.id = b.boleto_venta_id
        WHERE v.canal = 'web' AND v.token_publico IS NULL AND v.factura_id IS NULL
          AND b.estado = 'anulado' AND b.legacy_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM boleto_asiento o WHERE o.boleto_venta_id = v.id AND (o.estado <> 'anulado' OR o.legacy_id IS NULL))
          AND NOT EXISTS (SELECT 1 FROM boleto_asiento r WHERE r.reasignado_de_id = b.id)
          AND NOT EXISTS (SELECT 1 FROM encomienda e WHERE e.boleto_venta_id = v.id OR e.boleto_id = b.id)
          AND NOT EXISTS (SELECT 1 FROM pago_web p WHERE p.boleto_venta_id = v.id OR p.boleto_venta_regreso_id = v.id)";

    public function __construct(private readonly Connection $db) {}

    /** @return array{boletos: int, ventas: int} las que hay aquí */
    public function contar(): array
    {
        $fila = $this->db->fetchAssociative("SELECT COUNT(*) AS boletos, COUNT(DISTINCT v.id) AS ventas " . self::DESDE);

        return ["boletos" => (int) ($fila["boletos"] ?? 0), "ventas" => (int) ($fila["ventas"] ?? 0)];
    }

    /**
     * Boletos de aquí que son precompras anuladas: de `$entre`, o los
     * primeros `$limite` de todos.
     *
     * @param list<int>|null $entre
     *
     * @return list<int>
     */
    public function boletos(?array $entre = null, int $limite = self::LOTE): array
    {
        if ($entre === []) {
            return [];
        }
        $parametros = ["limite" => $limite];
        $tipos = ["limite" => ParameterType::INTEGER];
        $filtro = "";
        if ($entre !== null) {
            $filtro = " AND b.id IN (:entre)";
            $parametros["entre"] = $entre;
            $tipos["entre"] = ArrayParameterType::INTEGER;
        }

        return array_map("intval", $this->db->fetchFirstColumn(
            "SELECT b.id " . self::DESDE . $filtro . " ORDER BY b.id LIMIT :limite",
            $parametros,
            $tipos,
        ));
    }

    /**
     * Borra los de `$boletos` que son precompras anuladas, su bitácora y su
     * venta (las demás no se tocan). Va en la transacción de quien llama.
     *
     * @param list<int> $boletos
     *
     * @return array{boletos: int, ventas: int, bitacora: int} lo que borró
     */
    public function borrar(array $boletos): array
    {
        $ids = $this->boletos($boletos, max(1, count($boletos)));
        if ($ids === []) {
            return ["boletos" => 0, "ventas" => 0, "bitacora" => 0];
        }
        $p = ["ids" => $ids];
        $t = ["ids" => ArrayParameterType::INTEGER];
        $ventas = array_map("intval", $this->db->fetchFirstColumn("SELECT DISTINCT boleto_venta_id FROM boleto_asiento WHERE id IN (:ids)", $p, $t));
        $bitacora = $this->db->executeStatement("DELETE FROM bitacora WHERE entidad = 'boleto' AND registro_id IN (:ids)", $p, $t);
        $borrados = $this->db->executeStatement("DELETE FROM boleto_asiento WHERE id IN (:ids)", $p, $t);
        $sinBoletos = $this->db->executeStatement(
            "DELETE FROM boleto_venta v WHERE v.id IN (:ventas) AND NOT EXISTS (SELECT 1 FROM boleto_asiento b WHERE b.boleto_venta_id = v.id)",
            ["ventas" => $ventas],
            ["ventas" => ArrayParameterType::INTEGER],
        );

        return ["boletos" => (int) $borrados, "ventas" => (int) $sinBoletos, "bitacora" => (int) $bitacora];
    }
}
