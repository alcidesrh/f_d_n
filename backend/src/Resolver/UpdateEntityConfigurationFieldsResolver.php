<?php

namespace App\Resolver;

use ApiPlatform\GraphQl\Resolver\MutationResolverInterface;
use ApiPlatform\Metadata\IriConverterInterface;
use App\Entity\EntityConfiguration;
use App\Entity\FormFieldConfig;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * Guarda los campos del formulario de una entidad desde el editor (las
 * configuraciones del listado van por `/api/configuracion-listados`,
 * ADR-043). Los navegadores se
 * enteran por la revisión de la metadata que se publica al terminar la
 * petición (ADR-036).
 */
final class UpdateEntityConfigurationFieldsResolver implements MutationResolverInterface
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private IriConverterInterface $iriConverter,
    ) {}

    public function __invoke($item, array $context): EntityConfiguration
    {
        $args = $context['args']['input'];

        // Cargar la entidad (acepta IRI o ID numérico)
        // $id = $this->extractId($args['id']);
        $entity = $this->entityManager->getRepository(EntityConfiguration::class)->findOneBy(['entityClass' => $args['entityClass']]);

        if (!$entity) {
            throw new \RuntimeException('EntityConfiguration no encontrada');
        }

        // Procesar formFieldConfigs (JSON string → array)
        if (isset($args['formFields'])) {
            foreach ($args['formFields'] as $data) {
                $field = $this->iriConverter->getResourceFromIri($data['id']);
                // Solo campos de esta configuración: el IRI viene del cliente y `loadData` llama
                // a los setters de cualquier entidad (posiciones de menús, de otras configuraciones…).
                if (!$field instanceof FormFieldConfig || $field->entityConfig->getId() !== $entity->getId()) {
                    throw new AccessDeniedHttpException('Ese campo no es de esta configuración.');
                }
                $field->loadData($data);
            }
        }
        $entity->markAsUpdated();
        $this->entityManager->flush();

        return $entity;
    }

    private function extractId(string|int $iriOrId): int|string
    {
        if (is_string($iriOrId) && str_starts_with($iriOrId, '/')) {
            $parts = explode('/', rtrim($iriOrId, '/'));
            return end($parts);
        }
        return $iriOrId;
    }
}
