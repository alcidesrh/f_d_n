<?php

declare(strict_types=1);

namespace App\Sincronizacion\Legado;

/**
 * Una instancia que no es la principal del legado intentó escribir allá
 * (ADR-084): solo la principal escribe; las demás solo traen.
 */
final class NoEsPrincipal extends \LogicException
{
    public function __construct(public readonly string $instancia, public readonly ?string $principal)
    {
        $esta = $instancia === "" ? "Esta instancia de FDN (sin SINCRONIZACION_INSTANCIA)" : "Esta instancia de FDN («{$instancia}»)";
        parent::__construct($principal === null
            ? "{$esta} no escribe en el legado: no tiene instalada la versión " . Instancias::VERSION_ESQUEMA . " de la sincronización (la instala la principal con app:sincronizacion:instalar-legado)."
            : "{$esta} no es la principal del legado («{$principal}»): no escribe allá. Si solo debe traer, ponga SINCRONIZACION_SOLO_TRAER=1; si debe ser la principal, instale desde aquí con --tomar-principal.");
    }
}
