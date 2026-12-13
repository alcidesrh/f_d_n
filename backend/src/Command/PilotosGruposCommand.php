<?php

declare(strict_types=1);

namespace App\Command;

use App\Piloto\GrupoPilotos;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

/** Crea y pone al día los grupos «Pilotos {empresa}» del chat (ADR-085). Se hace solo al cambiar usuarios o accesos; esto es a mano (p. ej. tras vencer una asignación). */
#[AsCommand(name: "app:pilotos:grupos", description: "Crea y pone al día los grupos de pilotos del chat")]
final class PilotosGruposCommand extends Command
{
    public function __construct(private readonly GrupoPilotos $grupos)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $output->writeln(sprintf("Grupos de pilotos que cambiaron: %d", $this->grupos->sincronizarTodos()));

        return Command::SUCCESS;
    }
}
