<?php

declare(strict_types=1);

namespace App\Tests\Agencia;

use App\Agencia\ReglasAccesoAgencia;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** La app de agencias es solo para usuarios de agencia; ellos siguen entrando por la web (ADR-086). */
final class ReglasAccesoAgenciaTest extends TestCase
{
    private const WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0';
    private const APP = 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile FDN-Agencia/1';

    /** @return iterable<string, array{bool, ?string, ?string}> */
    public static function casos(): iterable
    {
        yield 'agencia en su app' => [true, self::APP, null];
        yield 'agencia en el sistema web' => [true, self::WEB, null];
        yield 'agencia sin User-Agent' => [true, null, null];
        yield 'personal en el sistema web' => [false, self::WEB, null];
        yield 'personal en la app de agencias' => [false, self::APP, ReglasAccesoAgencia::SOLO_AGENCIAS];
    }

    #[DataProvider('casos')]
    public function testRechazo(bool $esDeAgencia, ?string $userAgent, ?string $esperado): void
    {
        self::assertSame($esperado, ReglasAccesoAgencia::rechazo($esDeAgencia, $userAgent));
    }
}
