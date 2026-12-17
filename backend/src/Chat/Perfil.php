<?php

declare(strict_types=1);

namespace App\Chat;

use App\Acceso\Alcance;
use App\Acceso\Ubicacion;
use App\Cuenta\FotoPerfil;
use App\Entity\Usuario;

/**
 * Lo que el chat sabe de un usuario para decidir con quién habla y cómo se
 * presenta: su ámbito (administración, estación o agencia) y su lugar.
 * Un usuario de piloto (ADR-085) lleva la empresa de su piloto; quien atiende
 * a los pilotos, dónde tiene `piloto.logistica`.
 */
final class Perfil
{
    public const ADMINISTRACION = "administracion";
    public const ESTACION = "estacion";
    public const AGENCIA = "agencia";

    public function __construct(
        public readonly int $id,
        public readonly string $nombre,
        public readonly ?int $agencia = null,
        public readonly ?int $estacion = null,
        public readonly ?string $lugar = null,
        /** URL firmada de la foto de perfil, relativa a la API (`FotoPerfil::url`). */
        public readonly ?string $foto = null,
        /** Es la cuenta de un piloto (o copiloto) de la app de pilotos. */
        public readonly bool $piloto = false,
        /** La empresa de ese piloto; null si no tiene. */
        public readonly ?int $empresaPiloto = null,
        /** Dónde atiende a los pilotos (`piloto.logistica`); null = en ninguna parte. */
        public readonly ?Alcance $logistica = null,
        /**
         * Es contacto de las agencias (`agencia.logistica`, ADR-086). Null: no se
         * calculó (el correo interno), y una agencia habla con la administración
         * como antes.
         */
        public readonly ?bool $logisticaAgencias = null,
    ) {}

    public static function de(Usuario $u, ?FotoPerfil $fotos = null, ?Alcance $logistica = null, ?bool $logisticaAgencias = null): self
    {
        $nombre = trim(($u->getNombre() ?? "") . " " . ($u->getApellido() ?? ""));
        $agencia = $u->getAgencia();
        $estacion = $u->getEstacion();

        return new self(
            (int) $u->getId(),
            $nombre !== "" ? $nombre : $u->getUsername(),
            $agencia?->getId(),
            $estacion?->getId(),
            $agencia?->getNombre() ?? $estacion?->getNombre(),
            $fotos?->url($u),
            $u->esPiloto(),
            $u->getPiloto()?->getEmpresa()?->getId(),
            $logistica !== null && !$logistica->vacio() ? $logistica : null,
            $logisticaAgencias,
        );
    }

    /** Atiende a los pilotos de `$empresa` (puede conversar con ellos). */
    public function atiendePilotosDe(?int $empresa): bool
    {
        return $empresa !== null && !$this->piloto && $this->logistica?->contiene(Ubicacion::empresa($empresa)) === true;
    }

    public function ambito(): string
    {
        return match (true) {
            $this->agencia !== null => self::AGENCIA,
            $this->estacion !== null => self::ESTACION,
            default => self::ADMINISTRACION,
        };
    }

    /** @return array<string, mixed> */
    public function aArray(): array
    {
        return [
            "id" => $this->id,
            "nombre" => $this->nombre,
            "ambito" => $this->ambito(),
            "lugar" => $this->lugar,
            "foto" => $this->foto,
        ];
    }
}
