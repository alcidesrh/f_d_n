<?php

declare(strict_types=1);

namespace App\Salida;

use App\Entity\Salida;

/**
 * Lo que hace "idénticas" a dos salidas para propagar un cambio (ADR-024):
 * misma ruta, bus, empresa y hora del día; solo cambia el día. Puro.
 */
final class FirmaSalida
{
    public static function de(?int $rutaId, ?int $busId, ?int $empresaId, \DateTimeInterface $fecha): string
    {
        return sprintf("%d|%d|%d|%s", $rutaId ?? 0, $busId ?? 0, $empresaId ?? 0, $fecha->format("H:i"));
    }

    public static function deSalida(Salida $s): string
    {
        return self::de($s->getRuta()?->getId(), $s->getBus()?->getId(), $s->getEmpresa()?->getId(), $s->getFecha());
    }

    /**
     * La fecha de una idéntica cuando la salida pasa de `$antes` a
     * `$despues`: se corre los mismos días de calendario y toma la hora
     * nueva (como comparten la hora, es sumarle la diferencia).
     */
    public static function corrida(\DateTimeInterface $fecha, \DateTimeInterface $antes, \DateTimeInterface $despues): \DateTime
    {
        $dia = static fn(\DateTimeInterface $f) => \DateTimeImmutable::createFromInterface($f)->setTime(0, 0);
        $dias = (int) $dia($antes)->diff($dia($despues))->format("%r%a");

        return \DateTime::createFromInterface($fecha)->modify(sprintf("%+d days", $dias))->setTime((int) $despues->format("H"), (int) $despues->format("i"));
    }
}
