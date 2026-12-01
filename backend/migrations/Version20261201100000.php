<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Pago en dólares y mantenimiento de la página web: quetzales por dólar y
 * mantenimiento en configuracion_pagina; lo cobrado a la tarjeta en otra
 * moneda (con su tasa) en pago_web.
 */
final class Version20261201100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Tasa del dólar y mantenimiento de la página; cobro en dólares de pago_web';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE configuracion_pagina ADD tasa_dolar NUMERIC(10, 4) DEFAULT '7.0000' NOT NULL");
        $this->addSql('ALTER TABLE configuracion_pagina ADD mantenimiento BOOLEAN DEFAULT false NOT NULL');
        $this->addSql('ALTER TABLE pago_web ADD cobrado_centavos INT DEFAULT NULL');
        $this->addSql('ALTER TABLE pago_web ADD cobrado_moneda VARCHAR(3) DEFAULT NULL');
        $this->addSql('ALTER TABLE pago_web ADD tasa_cambio NUMERIC(10, 4) DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE configuracion_pagina DROP tasa_dolar');
        $this->addSql('ALTER TABLE configuracion_pagina DROP mantenimiento');
        $this->addSql('ALTER TABLE pago_web DROP cobrado_centavos');
        $this->addSql('ALTER TABLE pago_web DROP cobrado_moneda');
        $this->addSql('ALTER TABLE pago_web DROP tasa_cambio');
    }
}
