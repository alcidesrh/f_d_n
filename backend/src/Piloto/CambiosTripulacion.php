<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Entity\Salida;
use Symfony\Contracts\Service\ResetInterface;

/**
 * Lo que tocó a pilotos y copilotos en esta petición, comando o mensaje
 * (`VigiaTripulacion`). Se avisa al terminar (`AvisosTripulacion`), después
 * de comprobarlo en la base: lo que se revirtió no se avisa. Los ids de
 * piloto son de `Piloto`, no de `Usuario`.
 */
final class CambiosTripulacion implements ResetInterface
{
    /** @var list<Salida> salidas nuevas con bus (aún sin id al anotarlas) */
    public array $nuevas = [];

    /** @var array<int, true> salidas que quedaron con otro bus: se avisa a su tripulación */
    public array $asignadas = [];

    /** @var array<int, list<int>> salida → pilotos que tenía antes de cambiarle el bus */
    public array $retiradas = [];

    /** @var array<int, array{descripcion: string, fecha: int, pilotos: list<int>}> salida anulada → su tripulación */
    public array $anuladas = [];

    /** @var array<int, array{descripcion: string, fecha: int, pilotos: list<int>}> salida borrada → su tripulación */
    public array $eliminadas = [];

    /** @var array<int, list<int>> bus → pilotos que dejó (por cambio de piloto o copiloto) */
    public array $busesDejados = [];

    /** @var array<int, list<int>> bus → pilotos que llegaron (de piloto o de copiloto) */
    public array $busesNuevos = [];

    public function hay(): bool
    {
        return $this->nuevas !== [] || $this->asignadas !== [] || $this->retiradas !== [] || $this->anuladas !== [] || $this->eliminadas !== [] || $this->busesDejados !== [] || $this->busesNuevos !== [];
    }

    /** Lo anotado, y lo olvida (lo que se anote al avisar queda para la próxima vez). */
    public function tomar(): self
    {
        $copia = clone $this;
        $this->reset();

        return $copia;
    }

    public function reset(): void
    {
        $this->nuevas = $this->asignadas = $this->retiradas = $this->anuladas = $this->eliminadas = $this->busesDejados = $this->busesNuevos = [];
    }
}
