<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Venta pausada por salida (ADR-080): mientras esté pausada no se ofrece ni
 * se vende en estaciones, agencias ni la página web.
 */
final class Version20261206150000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Venta pausada por salida';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE salida ADD venta_pausada BOOLEAN DEFAULT false NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE salida DROP venta_pausada');
    }
}
