<?php

declare(strict_types=1);

namespace App\Command;

use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Deja inofensiva una copia de la base de la VPS en otro FDN (`make copia-vps`,
 * ADR-084): que no factura, no cobra, no manda correos ni push, no acepta los
 * tokens de allá y arranca con la sincronización apagada. Los proveedores quedan
 * apagados: en desarrollo se usan los simulados.
 *
 * Se niega en producción y si esta instancia no es «solo traer»: la VPS en dev
 * (`make vps`) usa la misma base que prod.
 */
#[AsCommand(
    name: 'app:copia:neutralizar',
    description: 'Quita de una copia de la base de la VPS las credenciales, los tokens y las suscripciones, y apaga la sincronización (solo desarrollo y «solo traer»).',
)]
final class NeutralizarCopiaCommand extends Command
{
    /** Qué se hace, en orden; cada uno en la misma transacción. */
    private const PASOS = [
        'Factura electrónica (Forcon) apagada y sin credenciales' => [
            "UPDATE configuracion_forcon SET activo = false, usuario = NULL, clave_cifrada = NULL",
            "DELETE FROM credencial_fel",
        ],
        'Pagos con tarjeta (Cybersource) apagados y sin comercios' => [
            "UPDATE configuracion_cybersource SET activo = false",
            "DELETE FROM credencial_pago",
        ],
        'Correo apagado, sin tokens ni clave del webhook' => [
            "UPDATE configuracion_correo SET activo = false, tokens = '{}', clave_webhook = NULL",
            "UPDATE suscripcion_reporte SET por_correo = false WHERE por_correo",
        ],
        'Sesiones de la VPS cerradas' => [
            "DELETE FROM api_token",
        ],
        'Notificaciones push sin destinatarios' => [
            "DELETE FROM suscripcion_push",
            "DELETE FROM dispositivo_push",
        ],
        'Sin los mensajes que la VPS tenía en cola (correos, push, tareas) ni su caché' => [
            "DELETE FROM messenger_messages",
            "DELETE FROM cache_items",
        ],
        'Sincronización apagada, sin lo que la VPS iba a llevar al legado' => [
            "UPDATE sync_estado SET activo = false, ultimo_error = NULL, cambiado_en = NOW(), cambiado_por = 'app:copia:neutralizar'",
            "DELETE FROM sync_apartado",
            "DELETE FROM sync_cambio",
        ],
    ];

    public function __construct(
        private readonly Connection $db,
        #[Autowire('%kernel.environment%')]
        private readonly string $entorno,
        #[Autowire(env: 'bool:SINCRONIZACION_SOLO_TRAER')]
        private readonly bool $soloTraer,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('si', null, InputOption::VALUE_NONE, 'Confirmar: esta base es una copia');
        $this->addOption('no-es', null, InputOption::VALUE_REQUIRED, 'Identidad del clúster de la VPS (system_identifier): si esta base es esa, se niega');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        if ($this->entorno === 'prod') {
            $io->error('No en producción: esto es para una copia de la base en otro FDN.');

            return Command::FAILURE;
        }
        if (!$this->soloTraer) {
            $io->error('Esta instancia no es «solo traer» (SINCRONIZACION_SOLO_TRAER=1): una copia de la VPS lo es. La VPS en dev usa la base de prod.');

            return Command::FAILURE;
        }
        if (!$input->getOption('si')) {
            $io->error('Falta --si: confirma que esta base es una copia.');

            return Command::FAILURE;
        }
        $original = (string) $input->getOption('no-es');
        if ($original !== '' && (string) $this->db->fetchOne('SELECT system_identifier FROM pg_control_system()') === $original) {
            $io->error('Esta base es la original, no una copia (la misma identidad que --no-es).');

            return Command::FAILURE;
        }

        $hechos = $this->db->transactional(function (Connection $db): array {
            $hechos = [];
            foreach (self::PASOS as $que => $sentencias) {
                $filas = 0;
                foreach ($sentencias as $sql) {
                    $filas += (int) $db->executeStatement($sql);
                }
                $hechos[] = [$que, $filas];
            }

            return $hechos;
        });
        $io->table(['Paso', 'Filas'], $hechos);
        $io->success('Copia neutralizada. Los proveedores simulados quedan en su lugar; la sincronización, apagada.');

        return Command::SUCCESS;
    }
}
