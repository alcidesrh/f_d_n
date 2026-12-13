<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Afectaciones de la app del piloto (ADR-085):
 *
 * - `afectacion.prioridad`: la urgencia que le dio quien reportó (null = la
 *   del tipo); rige el ritmo del centinela de esa afectación.
 * - `afectacion.partes`: las partes del bus que marcó el piloto.
 * - `tipo_afectacion.alerta_modal`: las graves y urgentes de ese tipo
 *   interrumpen la sesión de quien las atiende con un aviso que no se va
 *   hasta que se resuelven.
 * - Los tres tipos que reporta el piloto (bus, externa, pasajeros), para
 *   la logística de pilotos y, si es urgente, la administración. Si ya hay
 *   uno con el mismo código, se deja como está.
 */
final class Version20261213130000 extends AbstractMigration
{
    private const TIPOS = ['piloto_bus', 'piloto_externa', 'piloto_pasajeros'];

    public function getDescription(): string
    {
        return 'App del piloto: urgencia y partes en la afectación, alerta en el tipo y los tipos que reporta el piloto (ADR-085)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE afectacion ADD prioridad VARCHAR(12) DEFAULT NULL, ADD partes JSON DEFAULT NULL');
        $this->addSql('ALTER TABLE tipo_afectacion ADD alerta_modal BOOLEAN DEFAULT false NOT NULL');

        $this->addSql(<<<'SQL'
            INSERT INTO tipo_afectacion (codigo, nombre, descripcion, sujeto, owner, target, prioridad, intervalo_minutos, escalar_tras_minutos, escalamiento, alerta_modal) VALUES
            ('piloto_bus', 'Avería del bus (piloto)', 'El piloto reporta desde su app una falla del bus que conduce, con las partes afectadas.', 'bus', 'piloto.app', 'piloto.logistica', 'grave', 240, 1440, '["piloto.administracion"]', true),
            ('piloto_externa', 'Afectación externa (piloto)', 'El piloto reporta desde su app algo de fuera que afecta el viaje: tránsito, bloqueos, clima, la vía.', 'bus', 'piloto.app', 'piloto.logistica', 'grave', 240, 1440, '["piloto.administracion"]', true),
            ('piloto_pasajeros', 'Problema con pasajeros (piloto)', 'El piloto reporta desde su app un problema con pasajeros a bordo.', 'bus', 'piloto.app', 'piloto.logistica', 'grave', 240, 1440, '["piloto.administracion"]', true)
            ON CONFLICT (codigo) DO NOTHING
            SQL);
    }

    public function down(Schema $schema): void
    {
        // Las afectaciones de esos tipos se van con ellos.
        $codigos = "'" . implode("', '", self::TIPOS) . "'";
        $this->addSql("DELETE FROM afectacion WHERE tipo_id IN (SELECT id FROM tipo_afectacion WHERE codigo IN ({$codigos}))");
        $this->addSql("DELETE FROM tipo_afectacion WHERE codigo IN ({$codigos})");
        $this->addSql('ALTER TABLE tipo_afectacion DROP alerta_modal');
        $this->addSql('ALTER TABLE afectacion DROP prioridad, DROP partes');
    }
}
