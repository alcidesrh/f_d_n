<?php

declare(strict_types=1);

namespace App\Filter;

use ApiPlatform\Doctrine\Orm\Filter\FilterInterface;
use ApiPlatform\Doctrine\Orm\Util\QueryNameGeneratorInterface;
use ApiPlatform\Metadata\Exception\PropertyNotFoundException;
use ApiPlatform\Metadata\Operation;
use ApiPlatform\Metadata\Property\Factory\PropertyMetadataFactoryInterface;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping\ClassMetadata;
use Doctrine\ORM\QueryBuilder;
use Doctrine\Persistence\ManagerRegistry;

/**
 * Orden del listado genérico: `order: [{campo: ASC|DESC}]` sobre cualquier
 * columna escalar mapeada y legible en la API, igual que `ColumnaFilter` para
 * filtrar. Lo que el listado ofrece como ordenable lo decide su configuración
 * (`sortable`); aquí solo se acepta el campo.
 *
 * No añade desempate: un orden sobre un campo que se repite (una fecha) deja
 * el orden entre iguales sin fijar, así que el cliente agrega `id`.
 *
 * No usa el alias `order.filter` de API Platform: ese nombre es global, y cada
 * entidad que lo declaraba con sus propios campos pisaba a las demás.
 */
final class OrdenColumnas implements FilterInterface
{
    private const TEXTO = [Types::STRING, Types::TEXT, Types::ASCII_STRING, Types::ENUM];
    private const ENTERO = [Types::INTEGER, Types::SMALLINT, Types::BIGINT];
    private const DECIMAL = [Types::FLOAT, Types::DECIMAL, Types::SMALLFLOAT];
    private const FECHA = [
        Types::DATE_MUTABLE, Types::DATE_IMMUTABLE,
        Types::DATETIME_MUTABLE, Types::DATETIME_IMMUTABLE,
        Types::DATETIMETZ_MUTABLE, Types::DATETIMETZ_IMMUTABLE,
    ];
    private const DIRECCIONES = ["ASC", "DESC"];

    /** @var array<class-string, list<string>> */
    private array $cache = [];

    public function __construct(
        private readonly ManagerRegistry $registry,
        private readonly PropertyMetadataFactoryInterface $propertyMetadata,
    ) {
    }

    public function getDescription(string $resourceClass): array
    {
        $description = [];
        foreach ($this->campos($resourceClass) as $campo) {
            $description["order[$campo]"] = ['property' => $campo, 'type' => 'string', 'required' => false];
        }

        return $description;
    }

    public function apply(QueryBuilder $queryBuilder, QueryNameGeneratorInterface $queryNameGenerator, string $resourceClass, ?Operation $operation = null, array $context = []): void
    {
        $orden = $context['filters']['order'] ?? null;
        if (!\is_array($orden)) {
            return;
        }

        $alias = $queryBuilder->getRootAliases()[0];
        $permitidos = $this->campos($resourceClass);
        foreach ($orden as $campo => $direccion) {
            if (!\is_string($direccion) || !\in_array($campo, $permitidos, true)) {
                continue;
            }
            $dir = strtoupper($direccion);
            if (!\in_array($dir, self::DIRECCIONES, true)) {
                continue;
            }
            $queryBuilder->addOrderBy("$alias.$campo", $dir);
        }
    }

    /** @return list<string> campos ordenables: escalares mapeados y legibles en la API */
    private function campos(string $resourceClass): array
    {
        if (isset($this->cache[$resourceClass])) {
            return $this->cache[$resourceClass];
        }

        $manager = $this->registry->getManagerForClass($resourceClass);
        if ($manager === null) {
            return $this->cache[$resourceClass] = [];
        }
        /** @var ClassMetadata $metadata */
        $metadata = $manager->getClassMetadata($resourceClass);

        $campos = [];
        foreach ($metadata->getFieldNames() as $campo) {
            if (str_contains($campo, '.') || !$this->legible($resourceClass, $campo)) {
                continue;
            }
            $tipo = $metadata->getTypeOfField($campo);
            $enum = ($metadata->getFieldMapping($campo)->enumType ?? null) !== null;
            if (
                $metadata->isIdentifier($campo)
                || $enum
                || \in_array($tipo, [...self::TEXTO, ...self::ENTERO, ...self::DECIMAL, ...self::FECHA, Types::BOOLEAN], true)
            ) {
                $campos[] = $campo;
            }
        }

        return $this->cache[$resourceClass] = $campos;
    }

    private function legible(string $resourceClass, string $campo): bool
    {
        try {
            return $this->propertyMetadata->create($resourceClass, $campo)->isReadable() !== false;
        } catch (PropertyNotFoundException) {
            return false;
        }
    }
}
