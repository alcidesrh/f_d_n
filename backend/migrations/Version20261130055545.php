<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Devoluciones sin respuesta (ADR-075): cuándo se resolvió una devolución
 * incierta, quién la marcó como «no salió» (null si la confirmó la pasarela)
 * y por qué.
 */
final class Version20261130055545 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Resolución de las devoluciones sin respuesta en reembolso_pago (ADR-075)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE reembolso_pago ADD resuelto TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
        $this->addSql('ALTER TABLE reembolso_pago ADD resolucion VARCHAR(500) DEFAULT NULL');
        $this->addSql('ALTER TABLE reembolso_pago ADD resuelto_por_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE reembolso_pago ADD CONSTRAINT FK_78A127881997914C FOREIGN KEY (resuelto_por_id) REFERENCES usuario (id) ON DELETE SET NULL NOT DEFERRABLE');
        $this->addSql('CREATE INDEX IDX_78A127881997914C ON reembolso_pago (resuelto_por_id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE reembolso_pago DROP CONSTRAINT FK_78A127881997914C');
        $this->addSql('DROP INDEX IDX_78A127881997914C');
        $this->addSql('ALTER TABLE reembolso_pago DROP resuelto');
        $this->addSql('ALTER TABLE reembolso_pago DROP resolucion');
        $this->addSql('ALTER TABLE reembolso_pago DROP resuelto_por_id');
    }
}
