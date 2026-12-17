<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Entity\Salida;

/**
 * El texto de los avisos automáticos a pilotos y copilotos (ADR-085). Una
 * operación que toca varias salidas (programarlas, cambiar el piloto de un
 * bus) da un solo aviso por persona, con la lista.
 */
final class TextosTripulacion
{
    public const ASIGNADA = 'asignada';
    public const RETIRADA = 'retirada';
    public const ANULADA = 'anulada';
    public const ELIMINADA = 'eliminada';

    /** Cuántas salidas se listan en un aviso; el resto se cuenta. */
    public const MAX_LISTA = 8;

    /** «Guatemala → Flores, sáb 14 de dic, 5:30 a. m., bus 123». */
    public static function describir(Salida $s): string
    {
        $fmt = new \IntlDateFormatter('es_GT', \IntlDateFormatter::NONE, \IntlDateFormatter::NONE, 'America/Guatemala', null, "EEE d 'de' MMM, h:mm a");
        $ruta = $s->getRuta();

        return sprintf(
            '%s → %s, %s%s',
            $ruta?->getOrigen()?->getNombre() ?? '?',
            $ruta?->getDestino()?->getNombre() ?? '?',
            $s->getFecha() ? rtrim($fmt->format($s->getFecha()), '.') : '?',
            $s->getBus() ? sprintf(', bus %s', $s->getBus()->getCodigo()) : '',
        );
    }

    /**
     * @param self::* $que
     * @param list<array{descripcion: string, copiloto: bool}> $salidas por fecha
     */
    public static function texto(string $que, array $salidas): string
    {
        $n = count($salidas);
        $linea = static fn(array $s) => $s['descripcion'] . ($que === self::ASIGNADA && $s['copiloto'] ? ' (de copiloto)' : '');
        if ($n === 1) {
            return match ($que) {
                self::ASIGNADA => sprintf('Lo asignaron a la salida %s. Está en Mis salidas.', $linea($salidas[0])),
                self::RETIRADA => sprintf('Ya no va en la salida %s: le asignaron otro bus o cambió la tripulación del bus.', $linea($salidas[0])),
                self::ANULADA => sprintf('Se anuló la salida %s.', $linea($salidas[0])),
                self::ELIMINADA => sprintf('Se eliminó la salida %s.', $linea($salidas[0])),
            };
        }
        $titulo = match ($que) {
            self::ASIGNADA => sprintf('Lo asignaron a %d salidas (están en Mis salidas):', $n),
            self::RETIRADA => sprintf('Ya no va en %d salidas: les asignaron otro bus o cambió la tripulación del bus:', $n),
            self::ANULADA => sprintf('Se anularon %d de sus salidas:', $n),
            self::ELIMINADA => sprintf('Se eliminaron %d de sus salidas:', $n),
        };
        $lineas = array_map(static fn(array $s) => '- ' . $linea($s), array_slice($salidas, 0, self::MAX_LISTA));
        if ($n > self::MAX_LISTA) {
            $lineas[] = sprintf('- y %d más.', $n - self::MAX_LISTA);
        }

        return $titulo . "\n" . implode("\n", $lineas);
    }
}
