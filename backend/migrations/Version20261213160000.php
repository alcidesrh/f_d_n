<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * App de agencias (ADR-086):
 *
 * - `agencia_ruta`: las rutas en que vende cada agencia (las que ofrece su
 *   app). Sin índice propio para `agencia_id`: la clave primaria lo cubre
 *   (`App\Doctrine\Schema\IndicesCubiertos`).
 * - `ROLE_AGENCIA_LOGISTICA` se creó a mano en el servidor: si existe con ese
 *   nombre se le suma `agencia.logistica` (contacto de las agencias en el
 *   chat). La migración no lo crea.
 */
final class Version20261213160000 extends AbstractMigration
{
    private const ROL = 'ROLE_AGENCIA_LOGISTICA';
    private const CAPACIDAD = 'agencia.logistica';

    public function getDescription(): string
    {
        return 'App de agencias: rutas de la agencia y agencia.logistica para ROLE_AGENCIA_LOGISTICA (ADR-086)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE agencia_ruta (agencia_id INT NOT NULL, ruta_id INT NOT NULL, PRIMARY KEY (agencia_id, ruta_id))');
        $this->addSql('CREATE INDEX IDX_C9E9F5AAABBC4845 ON agencia_ruta (ruta_id)');
        $this->addSql('ALTER TABLE agencia_ruta ADD CONSTRAINT FK_C9E9F5AAA6F796BE FOREIGN KEY (agencia_id) REFERENCES agencia (id) ON DELETE CASCADE NOT DEFERRABLE');
        $this->addSql('ALTER TABLE agencia_ruta ADD CONSTRAINT FK_C9E9F5AAABBC4845 FOREIGN KEY (ruta_id) REFERENCES ruta (id) ON DELETE CASCADE NOT DEFERRABLE');

        // Sin el operador `?` de jsonb: DBAL lo toma por un parámetro posicional.
        $this->addSql(
            "UPDATE role SET capacidades = (capacidades::jsonb || jsonb_build_array(CAST(:c AS text)))::json
             WHERE nombre = :rol AND NOT (capacidades::jsonb @> jsonb_build_array(CAST(:c AS text)))",
            ['c' => self::CAPACIDAD, 'rol' => self::ROL],
        );
    }

    public function down(Schema $schema): void
    {
        $this->addSql(
            "UPDATE role SET capacidades = COALESCE((SELECT json_agg(c) FROM json_array_elements_text(capacidades) AS c WHERE c <> :c), '[]'::json)
             WHERE nombre = :rol",
            ['c' => self::CAPACIDAD, 'rol' => self::ROL],
        );
        $this->addSql('DROP TABLE agencia_ruta');
    }
}
