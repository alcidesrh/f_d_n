<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * El cliente pospone su viaje desde «Mis compras»: tiempo mínimo antes de la
 * salida en configuracion_pagina.
 */
final class Version20261205120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Tiempo mínimo antes de la salida para que el cliente posponga su viaje';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE configuracion_pagina ADD posponer_minutos INT DEFAULT 120 NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE configuracion_pagina DROP posponer_minutos');
    }
}
