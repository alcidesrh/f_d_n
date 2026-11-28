<?php

declare(strict_types=1);

namespace App\Sincronizacion\Comando;

use App\Sincronizacion\Legado\PrecomprasAnuladas;
use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Option;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * Borra aquí las precompras de la página vieja que el legado anuló
 * (`PrecomprasAnuladas`). Sin `--aplicar` solo cuenta. La sincronización ya
 * no las trae: esto es para las que llegaron antes.
 */
#[AsCommand(name: "app:sincronizacion:borrar-precompras", description: "Borra las precompras de la página vieja que el legado anuló (sin --aplicar solo cuenta)")]
final class BorrarPrecomprasCommand
{
    public function __construct(
        private readonly PrecomprasAnuladas $precompras,
        private readonly Connection $db,
    ) {}

    public function __invoke(
        SymfonyStyle $io,
        #[Option(description: "Borrar; sin esta opción solo cuenta")] bool $aplicar = false,
    ): int {
        $hay = $this->precompras->contar();
        $io->writeln(sprintf("Precompras anuladas de la página vieja: <info>%d</info> boletos en <info>%d</info> ventas.", $hay["boletos"], $hay["ventas"]));
        if (!$aplicar) {
            $io->note("Sin --aplicar no se borra nada.");

            return 0;
        }

        $total = ["boletos" => 0, "ventas" => 0, "bitacora" => 0];
        while (($lote = $this->precompras->boletos()) !== []) {
            $hecho = $this->db->transactional(fn(): array => $this->precompras->borrar($lote));
            foreach ($hecho as $clave => $n) {
                $total[$clave] += $n;
            }
            if ($hecho["boletos"] === 0) {
                break;
            }
        }
        $io->success(sprintf("Borrados %d boletos, %d ventas y %d filas de bitácora.", $total["boletos"], $total["ventas"], $total["bitacora"]));

        return 0;
    }
}
