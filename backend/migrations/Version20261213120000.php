<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * App del piloto, base (ADR-085):
 *
 * - `usuario.piloto_id`: el piloto (o copiloto) que es el usuario. Un piloto
 *   tiene a lo sumo un usuario; borrar el piloto deja al usuario sin él.
 * - `ROLE_PILOTO`: el rol de la app del piloto (`piloto.app`). Se le asigna
 *   con la empresa del piloto al crearle la cuenta.
 * - `ROLE_LOGISTICA` y `ROLE_ADMINISTRACION` se crearon a mano en el
 *   servidor: si existen con esos nombres se les suman `piloto.logistica` y
 *   `piloto.administracion`. La migración no los crea.
 */
final class Version20261213120000 extends AbstractMigration
{
    private const SUMAR = [
        'ROLE_LOGISTICA' => 'piloto.logistica',
        'ROLE_ADMINISTRACION' => 'piloto.administracion',
    ];

    public function getDescription(): string
    {
        return 'App del piloto: usuario.piloto_id, ROLE_PILOTO y las capacidades de pilotos para logística y administración (ADR-085)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE usuario ADD piloto_id INT DEFAULT NULL');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_2265B05D9AAD4A8D ON usuario (piloto_id)');
        $this->addSql('ALTER TABLE usuario ADD CONSTRAINT FK_2265B05D9AAD4A8D FOREIGN KEY (piloto_id) REFERENCES piloto (id) ON DELETE SET NULL NOT DEFERRABLE');

        $this->addSql(
            "INSERT INTO role (nombre, descripcion, capacidades, limites, sistema)
             SELECT 'ROLE_PILOTO', 'Pilotos y copilotos: la app del piloto', '[\"piloto.app\"]', '{}', false
             WHERE NOT EXISTS (SELECT 1 FROM role WHERE nombre = 'ROLE_PILOTO')",
        );
        $this->addSql("UPDATE role SET capacidades = '[\"piloto.app\"]' WHERE nombre = 'ROLE_PILOTO' AND capacidades::text NOT LIKE '%\"piloto.app\"%'");

        // Sin el operador `?` de jsonb: DBAL lo toma por un parámetro posicional.
        foreach (self::SUMAR as $rol => $capacidad) {
            $this->addSql(
                "UPDATE role SET capacidades = (capacidades::jsonb || jsonb_build_array(CAST(:c AS text)))::json
                 WHERE nombre = :rol AND NOT (capacidades::jsonb @> jsonb_build_array(CAST(:c AS text)))",
                ['c' => $capacidad, 'rol' => $rol],
            );
        }
    }

    public function down(Schema $schema): void
    {
        foreach (self::SUMAR as $rol => $capacidad) {
            $this->addSql(
                "UPDATE role SET capacidades = COALESCE((SELECT json_agg(c) FROM json_array_elements_text(capacidades) AS c WHERE c <> :c), '[]'::json)
                 WHERE nombre = :rol",
                ['c' => $capacidad, 'rol' => $rol],
            );
        }
        $this->addSql("DELETE FROM role WHERE nombre = 'ROLE_PILOTO' AND NOT EXISTS (SELECT 1 FROM asignacion a WHERE a.rol_id = role.id)");
        $this->addSql('ALTER TABLE usuario DROP CONSTRAINT FK_2265B05D9AAD4A8D');
        $this->addSql('DROP INDEX UNIQ_2265B05D9AAD4A8D');
        $this->addSql('ALTER TABLE usuario DROP piloto_id');
    }
}
