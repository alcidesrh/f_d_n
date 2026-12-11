<?php

namespace App\Resolver;

use ApiPlatform\GraphQl\Resolver\MutationResolverInterface;
use ApiPlatform\Metadata\IriConverterInterface;
use App\Entity\EntityConfiguration;
use Doctrine\ORM\EntityManagerInterface;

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

        // Cargar la entidad por su clase
        $entity = $this->entityManager->getRepository(EntityConfiguration::class)->findOneBy(['entityClass' => $args['entityClass']]);

        if (!$entity) {
            throw new \RuntimeException('EntityConfiguration no encontrada');
        }

        // Procesar formFieldConfigs (JSON string → array)
        if (isset($args['formFields'])) {
            foreach ($args['formFields'] as $data) {
                $field = $this->iriConverter->getResourceFromIri($data['id']);
                $field->loadData($data);
            }
        }
        $entity->markAsUpdated();
        $this->entityManager->flush();

        return $entity;
    }
}
