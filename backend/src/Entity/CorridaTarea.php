<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/**
 * Una corrida de una tarea del programador (ADR-081): cuándo, cuánto tardó,
 * cómo terminó y quién la pidió si fue a mano. Se guardan los últimos días
 * (`RegistroTareas::HISTORIAL_DIAS`). La escribe `App\Programador\RegistroTareas` por DBAL.
 */
#[ORM\Entity(readOnly: true)]
#[ORM\Index(name: 'idx_corrida_tarea_codigo', columns: ['codigo', 'inicio'])]
#[ORM\Index(name: 'idx_corrida_tarea_inicio', columns: ['inicio'])]
class CorridaTarea
{
    #[ORM\Id]
    #[ORM\GeneratedValue(strategy: 'IDENTITY')]
    #[ORM\Column(type: 'bigint')]
    private ?string $id = null;

    #[ORM\Column(length: 40)]
    private string $codigo;

    #[ORM\Column]
    private \DateTimeImmutable $inicio;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $fin = null;

    #[ORM\Column(nullable: true)]
    private ?int $duracionMs = null;

    /** `ok`, `error` u `omitida`. */
    #[ORM\Column(length: 10)]
    private string $resultado;

    #[ORM\Column(type: 'text', nullable: true)]
    private ?string $error = null;

    #[ORM\Column(type: 'json', nullable: true)]
    private ?array $resumen = null;

    /** Quién la pidió a mano; null: el horario. */
    #[ORM\Column(length: 180, nullable: true)]
    private ?string $quien = null;

    private function __construct() {}

    public function getId(): ?string
    {
        return $this->id;
    }
}
