<?php

declare(strict_types=1);

namespace App\Tests\Agencia;

use App\Agencia\Siglas;
use PHPUnit\Framework\TestCase;

final class SiglasTest extends TestCase
{
    public function testUsaLaSiglaDelEnclave(): void
    {
        self::assertSame('GUA', Siglas::de('gua', 'Guatemala'));
    }

    public function testSinSiglaTomaTresLetrasDelNombre(): void
    {
        self::assertSame('FLO', Siglas::de(null, 'Flores'));
        self::assertSame('PET', Siglas::de('  ', 'Petén'));
        self::assertSame('ÁGU', Siglas::de(null, 'águila'));
        self::assertSame('?', Siglas::de(null, null));
    }

    public function testPar(): void
    {
        self::assertSame('GUA → FLO', Siglas::par('GUA', 'Guatemala', null, 'Flores'));
    }
}
