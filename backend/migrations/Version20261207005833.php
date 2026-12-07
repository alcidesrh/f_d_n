<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Alta y última modificación de cada tarifa (`TimestampableEntityTrait`). Las
 * tarifas que ya existían quedan sin fecha: no hay de dónde deducirla.
 */
final class Version20261207005833 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Tarifas de boletos: created_at y updated_at';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE boleto_tarifa ADD created_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
        $this->addSql('ALTER TABLE boleto_tarifa ADD updated_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE boleto_tarifa DROP created_at');
        $this->addSql('ALTER TABLE boleto_tarifa DROP updated_at');
    }
}
