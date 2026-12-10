<?php

declare(strict_types=1);

namespace App\GraphQL;

use ApiPlatform\GraphQl\Type\SchemaBuilderInterface;
use GraphQL\Type\Schema;

/**
 * El schema de GraphQL, una vez por proceso. API Platform lo vuelve a armar
 * en cada petición (recorre todos los recursos, sus campos, filtros y
 * mutaciones): 14–16 ms de cada consulta GraphQL, aunque los tipos ya estén en
 * su `TypesContainer`, que tampoco se vacía entre peticiones. Depende solo de
 * la metadata, que no cambia sin un despliegue (reinicia los workers de
 * FrankenPHP, como `MetadataEnMemoria`); la seguridad de cada operación se
 * evalúa al resolver, no al armar el schema. Por eso no se vacía entre
 * peticiones.
 */
final class EsquemaEnMemoria implements SchemaBuilderInterface
{
    private ?Schema $schema = null;

    public function __construct(
        private readonly SchemaBuilderInterface $interno,
    ) {}

    public function getSchema(): Schema
    {
        return $this->schema ??= $this->interno->getSchema();
    }
}
