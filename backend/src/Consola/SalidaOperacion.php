<?php

declare(strict_types=1);

namespace App\Consola;

use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Output\Output;
use Symfony\Component\Console\Output\OutputInterface;

/**
 * La salida de un comando mientras corre: se guarda en la fila de la
 * operación cada pocos segundos, así la pantalla la ve avanzar. Se queda
 * con el final si pasa del máximo.
 */
final class SalidaOperacion extends Output
{
    public const MAXIMO = 200_000;
    private const CADA_S = 2.0;

    private string $texto = '';
    private float $guardadoEn = 0.0;

    public function __construct(private readonly Connection $db, private readonly int $id)
    {
        parent::__construct(OutputInterface::VERBOSITY_NORMAL, false);
    }

    public function texto(): string
    {
        return $this->texto;
    }

    public function guardar(): void
    {
        $this->db->executeStatement('UPDATE operacion_consola SET salida = :salida WHERE id = :id', ['salida' => $this->texto, 'id' => $this->id]);
        $this->guardadoEn = microtime(true);
    }

    protected function doWrite(string $message, bool $newline): void
    {
        $this->texto .= $message . ($newline ? "\n" : '');
        if (strlen($this->texto) > self::MAXIMO) {
            $this->texto = "[…]\n" . substr($this->texto, -self::MAXIMO);
        }
        if (microtime(true) - $this->guardadoEn >= self::CADA_S) {
            $this->guardar();
        }
    }
}
