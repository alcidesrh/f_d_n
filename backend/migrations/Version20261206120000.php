<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Traslado de boletos (ADR-079):
 *
 * - `ex_boleto_asiento_tramo` pasa a ser diferible (por defecto se comprueba
 *   enseguida, como antes). El traslado la difiere al final de su transacción:
 *   dos boletos que intercambian asiento chocan a mitad de los UPDATE aunque
 *   el resultado final sea válido.
 * - `nat_bitacora_traslado`: el informe busca en la bitácora las filas de un
 *   traslado por su identificador (`detalle.traslado`). Solo existe aquí
 *   (ADR-056).
 */
final class Version20261206120000 extends AbstractMigration
{
    private const VIVOS = "WHERE (estado NOT IN ('anulado', 'reasignado', 'cancelado', 'pospuesto'))";

    public function getDescription(): string
    {
        return 'Traslado de boletos: exclusión de asientos diferible e índice del traslado en la bitácora';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE boleto_asiento DROP CONSTRAINT IF EXISTS ex_boleto_asiento_tramo');
        $this->addSql("ALTER TABLE boleto_asiento ADD CONSTRAINT ex_boleto_asiento_tramo EXCLUDE USING gist (salida_id WITH =, asiento_id WITH =, int4range(orden_sube, orden_baja) WITH &&) " . self::VIVOS . " DEFERRABLE INITIALLY IMMEDIATE");
        $this->addSql("CREATE INDEX nat_bitacora_traslado ON bitacora ((detalle->>'traslado')) WHERE entidad = 'boleto' AND detalle->>'traslado' IS NOT NULL");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX IF EXISTS nat_bitacora_traslado');
        $this->addSql('ALTER TABLE boleto_asiento DROP CONSTRAINT IF EXISTS ex_boleto_asiento_tramo');
        $this->addSql("ALTER TABLE boleto_asiento ADD CONSTRAINT ex_boleto_asiento_tramo EXCLUDE USING gist (salida_id WITH =, asiento_id WITH =, int4range(orden_sube, orden_baja) WITH &&) " . self::VIVOS);
    }
}
