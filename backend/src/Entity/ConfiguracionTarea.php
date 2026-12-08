<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/**
 * Lo que la administración cambió de una tarea del programador (ADR-081):
 * pausa, frecuencia, hora, tolerancia y parámetros. Una fila solo si cambió
 * algo. La leen y escriben `App\Programador\AjustesTareas` por DBAL.
 */
#[ORM\Entity(readOnly: true)]
class ConfiguracionTarea
{
    /** `App\Programador\Tarea` */
    #[ORM\Id]
    #[ORM\Column(length: 40)]
    private string $codigo;

    #[ORM\Column(options: ['default' => true])]
    private bool $activa = true;

    /** «10 minutes», «1 day»; null: la del catálogo. */
    #[ORM\Column(length: 30, nullable: true)]
    private ?string $frecuencia = null;

    /** «HH:MM», ancla del horario; null: la del catálogo. */
    #[ORM\Column(length: 5, nullable: true)]
    private ?string $hora = null;

    #[ORM\Column(length: 30, nullable: true)]
    private ?string $tolerancia = null;

    /** @var array<string, int> */
    #[ORM\Column(type: 'json', options: ['default' => '{}'])]
    private array $parametros = [];

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $cambiadoEn = null;

    #[ORM\Column(length: 180, nullable: true)]
    private ?string $cambiadoPor = null;

    private function __construct() {}

    public function getCodigo(): string
    {
        return $this->codigo;
    }
}
