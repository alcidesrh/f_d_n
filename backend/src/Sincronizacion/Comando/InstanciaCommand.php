<?php

declare(strict_types=1);

namespace App\Sincronizacion\Comando;

use App\Sincronizacion\Legado\Instancias;
use Symfony\Component\Console\Attribute\Argument;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * Las instancias de FDN que leen el legado (ADR-084).
 *
 * - `lista` (por defecto): cada una, si es la principal, su último latido y lo
 *   que espera en su cola.
 * - `alta`: esta instancia «solo traer» empieza a leer; su cola empieza ahora
 *   (`make copia-vps` la da de alta antes de copiar la base de la principal).
 * - `baja [nombre]`: el legado deja de anotarle cambios y su cola se borra.
 *   Otra que no sea esta, solo desde la principal.
 */
#[AsCommand(name: "app:sincronizacion:instancia", description: "Lista, da de alta o de baja las instancias de FDN que leen el legado")]
final class InstanciaCommand
{
    public function __construct(private readonly Instancias $instancias) {}

    public function __invoke(
        SymfonyStyle $io,
        #[Argument(description: "lista | alta | baja")] string $accion = "lista",
        #[Argument(description: "Para baja: la instancia (por defecto, esta)")] ?string $nombre = null,
    ): int {
        try {
            switch ($accion) {
                case "alta":
                    $alta = $this->instancias->alta();
                    $io->success("«{$this->instancias->nombre()}» dada de alta: el legado le anota los cambios desde ahora, con {$alta["heredadas"]} que la principal aún no procesó" . ($alta["borradas"] > 0 ? " (se borraron {$alta["borradas"]} de su cola anterior)." : "."));
                    break;
                case "baja":
                    $quien = $nombre ?? $this->instancias->nombre();
                    $borradas = $this->instancias->baja($nombre, "baja a mano desde «{$this->instancias->nombre()}»");
                    $io->success("«{$quien}» dada de baja; se borraron {$borradas} filas de su cola.");
                    break;
                case "lista":
                    break;
                default:
                    $io->error("Use `lista`, `alta` o `baja`.");

                    return 2;
            }
        } catch (\RuntimeException|\LogicException $e) {
            $io->error($e->getMessage());

            return 1;
        }
        $this->mostrar($io);

        return 0;
    }

    private function mostrar(SymfonyStyle $io): void
    {
        $io->writeln(sprintf("Esta instancia: <info>%s</info>", $this->instancias->nombre() ?: "(sin SINCRONIZACION_INSTANCIA)"));
        if (($impedimento = $this->instancias->impedimento()) !== null) {
            $io->warning($impedimento);
        }
        if ($this->instancias->versionLegado() < Instancias::VERSION_ESQUEMA) {
            return;
        }
        $io->table(
            ["Instancia", "Rol", "Activa", "Último latido", "Pendientes", "Con error", "Desde"],
            array_map(static fn(array $i) => [
                $i["nombre"],
                $i["principal"] ? "principal" : "solo trae",
                $i["activa"] ? "sí" : "no" . ($i["motivoBaja"] ? " ({$i["motivoBaja"]})" : ""),
                $i["vistoEn"] ?? "—",
                $i["pendientes"],
                $i["conError"],
                $i["masViejo"] ?? "—",
            ], $this->instancias->lista()),
        );
    }
}
