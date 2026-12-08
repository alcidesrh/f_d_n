<?php

declare(strict_types=1);

namespace App\Consola;

use Doctrine\DBAL\Connection;
use Psr\Log\LoggerInterface;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

/**
 * Corre en el worker de tareas pesadas un comando pedido desde la
 * administración, dentro de la misma aplicación (sin shell), y guarda su
 * salida y su código. Nunca relanza: un comando que falló no se reintenta
 * solo (podría ser destructivo); queda en `error` con lo que escribió.
 */
#[AsMessageHandler]
final class EjecutarComandoHandler
{
    public function __construct(
        private readonly OperacionesConsola $operaciones,
        private readonly KernelInterface $kernel,
        private readonly Connection $db,
        private readonly LoggerInterface $logger,
    ) {}

    public function __invoke(EjecutarComando $mensaje): void
    {
        $comando = $this->operaciones->tomar($mensaje->id);
        if ($comando === null) {
            return;
        }
        $salida = new SalidaOperacion($this->db, $mensaje->id);
        try {
            $c = CatalogoComandos::buscar($comando) ?? throw new ComandoRechazado(sprintf('«%s» ya no está en el catálogo.', $comando));
            $entrada = new ArrayInput(CatalogoComandos::argumentos($c, $this->operaciones->parametros($mensaje->id)));
            $entrada->setInteractive(false);
            $app = new Application($this->kernel);
            $app->setAutoExit(false);
            $app->setCatchExceptions(true);
            // Sin manejadores de señales propios: pisarían los del worker (SIGTERM para detenerse con calma).
            $app->setSignalsToDispatchEvent();
            $codigo = $app->run($entrada, $salida);
        } catch (\Throwable $e) {
            $salida->writeln(sprintf('%s: %s', (new \ReflectionClass($e))->getShortName(), $e->getMessage()));
            $this->logger->error('Operación de consola {id} ({comando}) falló: {error}', ['id' => $mensaje->id, 'comando' => $comando, 'error' => $e->getMessage(), 'exception' => $e]);
            $codigo = 1;
        }
        $this->operaciones->terminar($mensaje->id, $codigo, $salida->texto());
    }
}
