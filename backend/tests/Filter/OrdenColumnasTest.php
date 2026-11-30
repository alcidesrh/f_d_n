<?php

declare(strict_types=1);

namespace App\Tests\Filter;

use ApiPlatform\Doctrine\Orm\Util\QueryNameGenerator;
use App\Entity\Salida;
use App\Entity\Usuario;
use App\Filter\OrdenColumnas;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/** El orden del listado genérico: campos escalares legibles, dirección validada. */
final class OrdenColumnasTest extends KernelTestCase
{
    private OrdenColumnas $orden;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->orden = self::getContainer()->get(OrdenColumnas::class);
    }

    public function testOfreceLosCamposEscalaresDelRecurso(): void
    {
        $campos = array_keys($this->orden->getDescription(Salida::class));

        $this->assertContains('order[id]', $campos);
        $this->assertContains('order[fecha]', $campos);
        $this->assertNotContains('order[ruta]', $campos, 'una relación no se ordena');
    }

    public function testNoOfreceCamposNoLegibles(): void
    {
        $campos = array_keys($this->orden->getDescription(Usuario::class));

        $this->assertContains('order[username]', $campos);
        $this->assertNotContains('order[password]', $campos);
        $this->assertNotContains('order[foto]', $campos);
    }

    public function testOrdenaPorLosCamposPedidosEnLaDireccionDada(): void
    {
        $qb = self::getContainer()->get(EntityManagerInterface::class)
            ->getRepository(Salida::class)
            ->createQueryBuilder('s');

        $this->orden->apply($qb, new QueryNameGenerator(), Salida::class, null, [
            'filters' => ['order' => ['fecha' => 'desc', 'id' => 'asc', 'nope' => 'ASC', 'estado' => 'de lado']],
        ]);

        $this->assertStringContainsString('ORDER BY s.fecha DESC, s.id ASC', $qb->getDQL());
        $this->assertStringNotContainsString('nope', $qb->getDQL());
        $this->assertStringNotContainsString('estado', $qb->getDQL(), 'una dirección inválida no ordena');
    }

    public function testSinOrdenNoAgregaNada(): void
    {
        $qb = self::getContainer()->get(EntityManagerInterface::class)
            ->getRepository(Salida::class)
            ->createQueryBuilder('s');

        $this->orden->apply($qb, new QueryNameGenerator(), Salida::class, null, ['filters' => []]);

        $this->assertStringNotContainsString('ORDER BY', $qb->getDQL());
    }
}
