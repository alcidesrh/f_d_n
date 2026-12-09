<?php

namespace App\Tests\Entity;

use App\Administracion\Datos;
use App\Entity\Empresa;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Validator\Validation;

final class EmpresaColorTest extends TestCase
{
    public function testSinElegirTomaElDeSuIdEnLaPaleta(): void
    {
        $empresa = (new Empresa())->setNombre('Rosita');
        $empresa->setId(7);
        $this->assertSame(Empresa::PALETA[7], $empresa->getColor());
        $this->assertSame(Empresa::PALETA[1], Empresa::colorPorDefecto(11));
    }

    public function testElElegidoMandaYVaciarloVuelveAlDeSuId(): void
    {
        $empresa = (new Empresa())->setNombre('Maya de Oro')->setColor('orange');
        $empresa->setId(2);
        $this->assertSame('orange', $empresa->getColor());

        $empresa->setColor('');
        $this->assertSame(Empresa::PALETA[2], $empresa->getColor());
    }

    public function testLaPaletaPorDefectoEsDeColoresValidosYDistintos(): void
    {
        $this->assertSame([], array_diff(Empresa::PALETA, Datos::COLORES));
        $this->assertSame(Empresa::PALETA, array_values(array_unique(Empresa::PALETA)));
    }

    public function testSoloAdmiteColoresDeLaPaleta(): void
    {
        $validador = Validation::createValidatorBuilder()->enableAttributeMapping()->getValidator();
        $empresa = (new Empresa())->setNombre('Pionera');

        $this->assertCount(0, $validador->validate($empresa->setColor('teal')));
        $this->assertCount(0, $validador->validate($empresa->setColor(null)));
        $violaciones = $validador->validate($empresa->setColor('#ff0000'));
        $this->assertCount(1, $violaciones);
        $this->assertSame('color', $violaciones[0]->getPropertyPath());
    }
}
