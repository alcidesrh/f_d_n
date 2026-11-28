<?php

declare(strict_types=1);

namespace App\Sincronizacion\Legado\Importacion;

use App\Entity\Enum\EstadoSalida;

/**
 * Qué estado queda en una salida ya migrada cuando el legado la vuelve a
 * tocar (ADR-042). Puro.
 *
 * Aquí la salida avanza sin que el legado lo sepa: el abordaje y el cierre
 * por la hora (ADR-074) no se llevan allá. Una venta tardía en el legado
 * trae la salida con el estado de allá, casi siempre programada; si se
 * aplicara, la salida volvería atrás y el cierre la volvería a iniciar.
 */
final class EstadoSalidaLegado
{
    /**
     * El viaje, en el orden de `EstadoSalida::transicionesPermitidas`. La
     * cancelada no está: sale de la programada y no sigue.
     */
    private const AVANCE = [
        EstadoSalida::PROGRAMADA,
        EstadoSalida::ABORDANDO,
        EstadoSalida::INICIADA,
        EstadoSalida::FINALIZADA,
    ];

    /**
     * El del legado, salvo que esté más atrás en el viaje que el de aquí:
     * nunca se retrocede. Que el legado la cancele o la finalice se aplica
     * siempre. Una cancelada aquí toma el estado del legado: aquí no se
     * lleva la cancelación y allá la salida sigue viva.
     */
    public static function resultante(EstadoSalida $aqui, EstadoSalida $legado): EstadoSalida
    {
        $deAqui = array_search($aqui, self::AVANCE, true);
        $delLegado = array_search($legado, self::AVANCE, true);

        return $deAqui !== false && $delLegado !== false && $delLegado < $deAqui ? $aqui : $legado;
    }
}
