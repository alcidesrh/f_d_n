<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/**
 * Un comando de consola pedido desde la administración (ADR-081): quién, con
 * qué parámetros, en qué va y lo que escribió. La escriben
 * `App\Consola\OperacionesConsola` y el worker de tareas pesadas por DBAL.
 */
#[ORM\Entity(readOnly: true)]
#[ORM\Index(name: 'idx_operacion_consola_tema', columns: ['tema', 'id'])]
#[ORM\Index(name: 'idx_operacion_consola_estado', columns: ['estado'])]
class OperacionConsola
{
    #[ORM\Id]
    #[ORM\GeneratedValue(strategy: 'IDENTITY')]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 120)]
    private string $comando;

    /** `App\Consola\Tema` */
    #[ORM\Column(length: 20)]
    private string $tema;

    /** @var array<string, mixed> */
    #[ORM\Column(type: 'json', options: ['default' => '{}'])]
    private array $parametros = [];

    /** `en_cola`, `corriendo`, `ok`, `error`, `cancelada`, `interrumpida`. */
    #[ORM\Column(length: 15)]
    private string $estado;

    #[ORM\Column(nullable: true)]
    private ?int $codigoSalida = null;

    #[ORM\Column(type: 'text', nullable: true)]
    private ?string $salida = null;

    #[ORM\Column(length: 180, nullable: true)]
    private ?string $solicitadoPor = null;

    #[ORM\Column]
    private \DateTimeImmutable $solicitadoEn;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $inicio = null;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $fin = null;

    private function __construct() {}

    public function getId(): ?int
    {
        return $this->id;
    }
}
