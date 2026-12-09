<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * El color de cada empresa (`empresa.color`): una rampa de la paleta del
 * frontend que la distingue en el calendario de salidas y en el seguimiento.
 *
 * Las que ya existen reciben uno distinto cada una: Maya de Oro, el naranja
 * que ya tenía en el mapa del seguimiento; las demás, por id, los de la lista
 * sin el naranja. Las que lleguen después sin color toman el de su id
 * (`Empresa::PALETA`) hasta que se elija otro.
 */
final class Version20261209120000 extends AbstractMigration
{
    private const COLORES = ["blue", "teal", "red", "amber", "purple", "cyan", "pink", "green", "indigo", "violet", "lime", "rose", "sky", "emerald", "fuchsia", "yellow", "slate", "stone"];

    public function getDescription(): string
    {
        return 'Empresa: color (rampa de la paleta) con uno distinto para cada empresa existente';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE empresa ADD color VARCHAR(10) DEFAULT NULL');
        $this->addSql("UPDATE empresa SET color = 'orange' WHERE lower(nombre) LIKE '%maya de oro%' OR lower(coalesce(alias, '')) LIKE '%maya de oro%'");
        $lista = "ARRAY['" . implode("', '", self::COLORES) . "']";
        $this->addSql(sprintf(
            'UPDATE empresa e SET color = (%s)[(r.n %% %d) + 1] FROM (SELECT id, row_number() OVER (ORDER BY id) - 1 AS n FROM empresa WHERE color IS NULL) r WHERE e.id = r.id',
            $lista,
            \count(self::COLORES),
        ));
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE empresa DROP color');
    }
}
