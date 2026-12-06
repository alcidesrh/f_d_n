<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Ícono de Material Symbols de cada enclave (escalar GraphQL `IconName`): la
 * página web lo dibuja en el recorrido de las salidas. Nulo, el de por defecto.
 */
final class Version20261205223029 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ícono de cada enclave';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE enclave ADD icon VARCHAR(100) DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE enclave DROP icon');
    }
}
