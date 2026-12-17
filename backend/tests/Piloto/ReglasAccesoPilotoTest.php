<?php

declare(strict_types=1);

namespace App\Tests\Piloto;

use App\Piloto\ReglasAccesoPiloto;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** El piloto entra solo por su app, y su app es solo para pilotos (ADR-085). */
final class ReglasAccesoPilotoTest extends TestCase
{
    private const WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0';
    private const APP = 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile FDN-Piloto/1';

    /** @return iterable<string, array{bool, ?string, ?string}> */
    public static function casos(): iterable
    {
        yield 'piloto en su app' => [true, self::APP, null];
        yield 'piloto en el sistema web' => [true, self::WEB, ReglasAccesoPiloto::SOLO_APP];
        yield 'piloto sin User-Agent' => [true, null, ReglasAccesoPiloto::SOLO_APP];
        yield 'usuario en el sistema web' => [false, self::WEB, null];
        yield 'usuario sin User-Agent' => [false, null, null];
        yield 'usuario en la app del piloto' => [false, self::APP, ReglasAccesoPiloto::SOLO_PILOTOS];
    }

    #[DataProvider('casos')]
    public function testRechazo(bool $esPiloto, ?string $userAgent, ?string $esperado): void
    {
        self::assertSame($esperado, ReglasAccesoPiloto::rechazo($esPiloto, $userAgent));
    }
}
