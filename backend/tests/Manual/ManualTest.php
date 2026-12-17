<?php

declare(strict_types=1);

namespace App\Tests\Manual;

use App\Entity\Enum\TipoEntradaManual;
use App\Entity\Enum\TipoRecursoManual;
use App\Manual\Arbol;
use App\Manual\Bloques;
use App\Manual\Campos;
use App\Manual\ManualRechazado;
use App\Manual\TipoArchivo;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ManualTest extends TestCase
{
    // ── Bloques ─────────────────────────────────────────────────────────────

    public function testNormalizaLosBloquesYSoloGuardaLosCamposDeCadaTipo(): void
    {
        $bloques = Bloques::normalizar([
            ['tipo' => 'titulo', 'texto' => "  Vender   un\nboleto ", 'sobra' => 1],
            ['tipo' => 'texto', 'texto' => "Primero esto.  \r\n\r\n\r\n\r\n- uno\n- dos\n"],
            ['tipo' => 'aviso', 'tono' => 'advertencia', 'texto' => 'Ojo con la hora.'],
            ['tipo' => 'video', 'recurso' => 7, 'pie' => '  Paso a paso  '],
            ['tipo' => 'imagen', 'recurso' => 8, 'pie' => ''],
        ], [7 => TipoRecursoManual::Video, 8 => TipoRecursoManual::Imagen]);

        $this->assertSame([
            ['tipo' => 'titulo', 'texto' => 'Vender un boleto'],
            ['tipo' => 'texto', 'texto' => "Primero esto.\n\n- uno\n- dos"],
            ['tipo' => 'aviso', 'tono' => 'advertencia', 'texto' => 'Ojo con la hora.'],
            ['tipo' => 'video', 'recurso' => 7, 'pie' => 'Paso a paso'],
            ['tipo' => 'imagen', 'recurso' => 8, 'pie' => null],
        ], $bloques);
    }

    public function testRecursosReferidosSinRepetirNiValidar(): void
    {
        $this->assertSame([7, 9], Bloques::recursos([
            ['tipo' => 'video', 'recurso' => 7],
            ['tipo' => 'texto', 'recurso' => 3],
            ['tipo' => 'documento', 'recurso' => 9],
            ['tipo' => 'imagen', 'recurso' => 7],
            ['tipo' => 'imagen', 'recurso' => '5'],
            'basura',
        ]));
        $this->assertSame([], Bloques::recursos('no es lista'));
    }

    #[DataProvider('bloquesInvalidos')]
    public function testBloquesInvalidos(mixed $bloques, string $codigo): void
    {
        try {
            Bloques::normalizar($bloques, [7 => TipoRecursoManual::Video]);
            $this->fail('debía rechazarse');
        } catch (ManualRechazado $e) {
            $this->assertSame($codigo, $e->codigo);
        }
    }

    public static function bloquesInvalidos(): iterable
    {
        yield 'no es lista' => [['a' => ['tipo' => 'texto', 'texto' => 'x']], 'bloques_invalidos'];
        yield 'tipo desconocido' => [[['tipo' => 'html', 'texto' => '<b>x</b>']], 'bloque_tipo'];
        yield 'texto vacío' => [[['tipo' => 'texto', 'texto' => "  \n "]], 'bloque_vacio'];
        yield 'aviso sin tono' => [[['tipo' => 'aviso', 'tono' => 'rojo', 'texto' => 'x']], 'bloque_tono'];
        yield 'archivo que no existe' => [[['tipo' => 'video', 'recurso' => 99]], 'bloque_sin_archivo'];
        yield 'archivo de otro tipo' => [[['tipo' => 'imagen', 'recurso' => 7]], 'bloque_archivo_tipo'];
        yield 'demasiados' => [array_fill(0, Bloques::MAXIMO + 1, ['tipo' => 'titulo', 'texto' => 'x']), 'bloques_demasiados'];
    }

    // ── Árbol ───────────────────────────────────────────────────────────────

    public function testOcultaLasEntradasEnBorradorYLoQueCuelgaDeEllas(): void
    {
        $ocultas = Arbol::ocultas([
            ['id' => 1, 'padre' => null, 'visible' => true],
            ['id' => 2, 'padre' => 1, 'visible' => false],
            ['id' => 3, 'padre' => 2, 'visible' => true],
            ['id' => 4, 'padre' => 3, 'visible' => true],
            ['id' => 5, 'padre' => 1, 'visible' => true],
        ]);

        $this->assertSame([2, 3, 4], array_keys($ocultas));
    }

    public function testPublicarUnTutorialPublicaLosTemasQueLoContienen(): void
    {
        // 1 › 2 › {3, 4 › 5}; 6 aparte.
        $padres = [1 => null, 2 => 1, 3 => 2, 4 => 2, 5 => 4, 6 => null];

        $this->assertSame([3, 2, 1], Arbol::aPublicar($padres, 3, false), 'tutorial: él y sus temas');
        $this->assertEqualsCanonicalizing([2, 1, 3, 4, 5], Arbol::aPublicar($padres, 2, true), 'tema: además todo lo que tiene dentro');
        $this->assertSame([6], Arbol::aPublicar($padres, 6, true));
    }

    public function testColocaCadaEntradaConSuPadreYPosicion(): void
    {
        $colocadas = Arbol::colocar(
            [['id' => 3, 'hijos' => [['id' => 1], ['id' => 4, 'hijos' => []]]], ['id' => 2]],
            [1 => true, 2 => true, 3 => false, 4 => false],
        );

        $this->assertSame([
            ['id' => 3, 'padre' => null, 'posicion' => 0],
            ['id' => 1, 'padre' => 3, 'posicion' => 0],
            ['id' => 4, 'padre' => 3, 'posicion' => 1],
            ['id' => 2, 'padre' => null, 'posicion' => 1],
        ], $colocadas);
    }

    #[DataProvider('ordenesInvalidos')]
    public function testOrdenesInvalidos(mixed $arbol, string $codigo): void
    {
        try {
            Arbol::colocar($arbol, [1 => false, 2 => true]);
            $this->fail('debía rechazarse');
        } catch (ManualRechazado $e) {
            $this->assertSame($codigo, $e->codigo);
        }
    }

    public static function ordenesInvalidos(): iterable
    {
        yield 'falta una' => [[['id' => 1]], 'orden_incompleto'];
        yield 'repetida' => [[['id' => 1, 'hijos' => [['id' => 2]]], ['id' => 2]], 'orden_invalido'];
        yield 'no existe' => [[['id' => 1], ['id' => 2], ['id' => 3]], 'orden_desfasado'];
        yield 'tutorial con hijos' => [[['id' => 2, 'hijos' => [['id' => 1]]]], 'tutorial_con_hijos'];
        yield 'no es lista' => ['x', 'orden_invalido'];
    }

    public function testNoPasaDeLaProfundidadMaxima(): void
    {
        $tutoriales = [];
        $arbol = [];
        for ($id = Arbol::PROFUNDIDAD + 1; $id >= 1; $id--) {
            $tutoriales[$id] = false;
            $arbol = [['id' => $id, 'hijos' => $arbol]];
        }

        try {
            Arbol::colocar($arbol, $tutoriales);
            $this->fail('debía rechazarse');
        } catch (ManualRechazado $e) {
            $this->assertSame('orden_profundo', $e->codigo);
        }
        // Sin la raíz, la cadena tiene exactamente `PROFUNDIDAD` niveles: vale.
        unset($tutoriales[1]);
        $this->assertCount(Arbol::PROFUNDIDAD, Arbol::colocar($arbol[0]['hijos'], $tutoriales));
    }

    // ── Campos ──────────────────────────────────────────────────────────────

    public function testCamposDeUnaEntrada(): void
    {
        $this->assertSame('Venta en taquilla', Campos::titulo(['titulo' => "  Venta  en\ttaquilla "]));
        $this->assertNull(Campos::icono(['icono' => '']));
        $this->assertSame('point-of-sale', Campos::icono(['icono' => 'point-of-sale']));
        $this->assertNull(Campos::resumen([]));
        $this->assertSame(TipoEntradaManual::Tutorial, Campos::tipo(['tipo' => 'tutorial']));
        $this->assertSame(12, Campos::id('12'));
        $this->assertNull(Campos::id(null));

        foreach ([fn() => Campos::titulo(['titulo' => ' ']), fn() => Campos::icono(['icono' => 'Mal Icono']), fn() => Campos::tipo(['tipo' => 'carpeta']), fn() => Campos::id('-3')] as $invalido) {
            try {
                $invalido();
                $this->fail('debía rechazarse');
            } catch (ManualRechazado) {
                $this->addToAssertionCount(1);
            }
        }
    }

    // ── Tipo de archivo ─────────────────────────────────────────────────────

    #[DataProvider('archivos')]
    public function testReconoceElTipoPorElContenido(string $contenido, string $extension, ?string $mime, ?TipoRecursoManual $tipo): void
    {
        $archivo = tempnam(sys_get_temp_dir(), 'manual');
        file_put_contents($archivo, $contenido);
        try {
            $reconocido = TipoArchivo::reconocer($archivo, $extension);
        } finally {
            unlink($archivo);
        }

        $this->assertSame($mime, $reconocido[1] ?? null);
        $this->assertSame($tipo, $reconocido[0] ?? null);
    }

    public static function archivos(): iterable
    {
        yield 'mp4' => ["\x00\x00\x00\x20ftypisom\x00\x00\x02\x00", 'mp4', 'video/mp4', TipoRecursoManual::Video];
        yield 'mov' => ["\x00\x00\x00\x14ftypqt  \x00\x00\x00\x00", 'mov', 'video/quicktime', TipoRecursoManual::Video];
        yield 'mp4 con otra extensión' => ["\x00\x00\x00\x20ftypmp42\x00\x00\x00\x00", 'bin', 'video/mp4', TipoRecursoManual::Video];
        yield 'webm' => ["\x1A\x45\xDF\xA3\x9F\x42\x86\x81", 'webm', 'video/webm', TipoRecursoManual::Video];
        yield 'matroska no' => ["\x1A\x45\xDF\xA3\x9F\x42\x86\x81", 'mkv', null, null];
        yield 'heic no' => ["\x00\x00\x00\x18ftypheic\x00\x00\x00\x00", 'heic', null, null];
        yield 'audio m4a no' => ["\x00\x00\x00\x18ftypM4A \x00\x00\x00\x00", 'm4a', null, null];
        yield 'pdf' => ["%PDF-1.7\n...", 'pdf', 'application/pdf', TipoRecursoManual::Documento];
        yield 'pptx' => ["PK\x03\x04resto", 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', TipoRecursoManual::Documento];
        yield 'png' => [base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), 'png', 'image/png', TipoRecursoManual::Imagen];
        yield 'ejecutable no' => ["MZ\x90\x00", 'exe', null, null];
        yield 'html no' => ['<script>alert(1)</script>', 'html', null, null];
    }
}
