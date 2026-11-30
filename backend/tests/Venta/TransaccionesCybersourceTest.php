<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\ConfiguracionCybersource;
use App\Entity\CredencialPago;
use App\Entity\Empresa;
use App\Entity\Enum\TipoDevolucion;
use App\Excepcion\ParametroInvalido;
use App\Venta\CifradoCredenciales;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\Cybersource\AjustesCybersource;
use App\Venta\Pago\Cybersource\ClienteCybersource;
use App\Venta\Pago\Cybersource\CredencialesCybersource;
use App\Venta\Pago\Cybersource\DevolucionCybersource;
use App\Venta\Pago\Cybersource\TransaccionesCybersource;
use App\Venta\Pago\Transacciones\BusquedaTransacciones;
use App\Venta\Pago\Transacciones\EstadoTransaccion;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\EntityRepository;
use Money\Money;
use PHPUnit\Framework\TestCase;
use Psr\Log\NullLogger;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpClient\Response\MockResponse;

final class TransaccionesCybersourceTest extends TestCase
{
    private const SECRETO = "c2VjcmV0by1kZS1wcnVlYmEtY3liZXJzb3VyY2U=";
    private const HOY = "2026-11-29";

    /** @var list<array{metodo: string, url: string, cuerpo: mixed, encabezados: array<string, list<string>>}> */
    private array $peticiones = [];

    public function testBusquedaPorDefectoEsHoy(): void
    {
        $b = BusquedaTransacciones::desdeQuery(["empresa" => "3"], new \DateTimeImmutable(self::HOY . " 15:20"));

        self::assertSame(3, $b->empresa);
        self::assertSame(self::HOY . " 00:00", $b->desde->format("Y-m-d H:i"));
        self::assertSame(self::HOY, $b->hasta->format("Y-m-d"));
        self::assertSame(1, $b->pagina);
    }

    public function testBusquedaAcepta180DiasYNoMas(): void
    {
        // Del 3 de junio al 29 de noviembre son 180 días, contando los dos.
        $b = BusquedaTransacciones::desdeQuery(["empresa" => "1", "desde" => "2026-06-03", "hasta" => self::HOY, "monto" => "125.5", "tarjeta" => "1111", "correo" => " Ana.Perez@Ejemplo.com "], new \DateTimeImmutable(self::HOY));
        self::assertSame(12550, $b->centavos);
        self::assertSame("1111", $b->ultimos4);
        self::assertSame("ana.perez@ejemplo.com", $b->correo, "Cybersource lo busca exacto: se manda en minúsculas.");

        $this->expectException(ParametroInvalido::class);
        BusquedaTransacciones::desdeQuery(["empresa" => "1", "desde" => "2026-06-02", "hasta" => self::HOY], new \DateTimeImmutable(self::HOY));
    }

    /** @return iterable<string, array{array<string, string>}> */
    public static function busquedasInvalidas(): iterable
    {
        yield "sin empresa" => [[]];
        yield "fin antes del inicio" => [["empresa" => "1", "desde" => "2026-11-28", "hasta" => "2026-11-27"]];
        yield "referencia con espacios" => [["empresa" => "1", "referencia" => "abc def"]];
        yield "referencia con comodín" => [["empresa" => "1", "referencia" => "abc*"]];
        yield "tarjeta de 3 dígitos" => [["empresa" => "1", "tarjeta" => "111"]];
        yield "monto con tres decimales" => [["empresa" => "1", "monto" => "1.234"]];
        yield "correo sin arroba" => [["empresa" => "1", "correo" => "ana.ejemplo.com"]];
        yield "correo con comillas" => [["empresa" => "1", "correo" => '"a"@ejemplo.com']];
        yield "correo con comodín" => [["empresa" => "1", "correo" => "ana*"]];
    }

    /** @param array<string, string> $q */
    #[\PHPUnit\Framework\Attributes\DataProvider("busquedasInvalidas")]
    public function testBusquedaInvalida(array $q): void
    {
        $this->expectException(ParametroInvalido::class);
        BusquedaTransacciones::desdeQuery($q, new \DateTimeImmutable(self::HOY));
    }

    public function testConsultaDeLaBusqueda(): void
    {
        $b = BusquedaTransacciones::desdeQuery([
            "empresa" => "1",
            "desde" => "2026-11-28",
            "hasta" => self::HOY,
            "referencia" => "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b",
            "tarjeta" => "1111",
            "monto" => "250",
            "correo" => "ana@ejemplo.com",
            "pagina" => "2",
        ], new \DateTimeImmutable(self::HOY));
        $c = TransaccionesCybersource::consulta($b);

        // En milisegundos Unix (las fechas ISO no las acepta): medianoche de
        // Guatemala (06:00 UTC) del 28 y del 30, que no se incluye.
        self::assertSame(
            'submitTimeUtc:[1795845600000 TO 1796018400000} AND clientReferenceInformation.code:"0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" AND orderInformation.billTo.email:"ana@ejemplo.com" AND paymentInformation.card.suffix:1111 AND orderInformation.amountDetails.totalAmount:250.00',
            $c["query"],
        );
        self::assertSame(25, $c["offset"]);
        self::assertSame(25, $c["limit"]);
        self::assertSame("submitTimeUtc:desc", $c["sort"]);
        self::assertFalse($c["save"]);

        $porId = TransaccionesCybersource::consulta(BusquedaTransacciones::desdeQuery(["empresa" => "1", "referencia" => "7012345678901234567890"], new \DateTimeImmutable(self::HOY)));
        self::assertStringEndsWith(" AND id:7012345678901234567890", $porId["query"]);
    }

    public function testTransaccionDesdeLaRespuesta(): void
    {
        $t = TransaccionesCybersource::transaccion(self::cobro("7001", "250.00"));

        self::assertSame("7001", $t->id);
        self::assertSame(EstadoTransaccion::COBRADA, $t->estado);
        self::assertTrue($t->monto?->equals(Money::GTQ(25000)));
        self::assertSame("0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", $t->referencia);
        self::assertSame("visa", $t->marca);
        self::assertSame("1111", $t->ultimos4);
        self::assertSame("831000", $t->autorizacion);
        self::assertSame("autenticada", $t->autenticacion());
        self::assertSame("ACCEPT", $t->riesgo);
        self::assertSame("2026-11-29 12:00", $t->fecha?->format("Y-m-d H:i"));
        self::assertSame(["Autorización", "Captura"], array_column($t->aplicaciones, "nombre"));

        $a = $t->toArray();
        self::assertSame("Q 250.00", $a["monto"]["texto"]);
        self::assertSame(["marca" => "visa", "ultimos4" => "1111"], $a["tarjeta"]);
        self::assertArrayNotHasKey("prefix", $a["tarjeta"]);
    }

    public function testEstadoPorLasAplicaciones(): void
    {
        $ok = static fn(string $c) => ["codigo" => $c, "exito" => true];
        $mal = static fn(string $c) => ["codigo" => $c, "exito" => false];

        self::assertSame(EstadoTransaccion::COBRADA, EstadoTransaccion::de([$ok("ics_pa_validate"), $ok("ics_auth"), $ok("ics_bill")]));
        self::assertSame(EstadoTransaccion::AUTORIZADA, EstadoTransaccion::de([$ok("ics_auth")]));
        self::assertSame(EstadoTransaccion::RECHAZADA, EstadoTransaccion::de([$mal("ics_auth")]));
        self::assertSame(EstadoTransaccion::REEMBOLSO, EstadoTransaccion::de([$ok("ics_credit")]));
        self::assertSame(EstadoTransaccion::RECHAZADA, EstadoTransaccion::de([$mal("ics_void")]));
        self::assertSame(EstadoTransaccion::ANULACION, EstadoTransaccion::de([$ok("ics_void")]));
        self::assertSame(EstadoTransaccion::AUTENTICACION, EstadoTransaccion::de([$ok("ics_pa_enroll")]));
        self::assertSame(EstadoTransaccion::OTRA, EstadoTransaccion::de([]));
    }

    public function testDetalleConSusRelacionadas(): void
    {
        $original = self::cobro("7001", "250.00") + ["_links" => ["relatedTransactions" => [
            ["href" => "https://apitest.cybersource.com/tss/v2/transactions/7002", "method" => "GET"],
            ["href" => "https://apitest.cybersource.com/tss/v2/transactions/7003", "method" => "GET"],
        ]]];
        $reembolso = ["id" => "7002", "submitTimeUtc" => "2026-11-29T19:00:00Z", "orderInformation" => ["amountDetails" => ["totalAmount" => "100", "currency" => "GTQ"]],
            "applicationInformation" => ["applications" => [["name" => "ics_credit", "rCode" => "1", "rFlag" => "SOK"]]]];
        $transacciones = $this->transacciones([[200, $original], [200, $reembolso], [404, []]]);

        $t = $transacciones->detalle(1, "7001");

        self::assertNotNull($t);
        self::assertSame(EstadoTransaccion::REEMBOLSADA_PARCIAL, $t->estado);
        self::assertCount(1, $t->relacionadas, "La relacionada que aún no está (404) no se muestra.");
        self::assertSame(EstadoTransaccion::REEMBOLSO, $t->relacionadas[0]->estado);
        self::assertSame("GET", $this->peticiones[0]["metodo"]);
        self::assertStringEndsWith("/tss/v2/transactions/7001", $this->peticiones[0]["url"]);
        self::assertSame([ClienteCybersource::HAL], $this->peticiones[0]["encabezados"]["accept"], "El detalle con application/json da 406.");
        $reclamos = (array) json_decode(base64_decode(strtr(explode(".", $this->peticiones[0]["encabezados"]["authorization"][0])[1], "-_", "+/")), true);
        self::assertSame("GET", $reclamos["request-method"]);
        self::assertArrayNotHasKey("digest", $reclamos, "Un GET va sin digest.");
    }

    public function testDetalleAnuladoYReembolsadoPorCompleto(): void
    {
        $cobro = TransaccionesCybersource::transaccion(self::cobro("7001", "250.00"));
        $anulacion = TransaccionesCybersource::transaccion(["id" => "7004", "applicationInformation" => ["applications" => [["name" => "ics_void", "rCode" => "1"]]]]);
        $reembolso = TransaccionesCybersource::transaccion(["id" => "7005", "orderInformation" => ["amountDetails" => ["totalAmount" => "250.00", "currency" => "GTQ"]],
            "applicationInformation" => ["applications" => [["name" => "ics_credit", "rCode" => "1"]]]]);

        self::assertSame(EstadoTransaccion::ANULADA, $cobro->conRelacionadas([$anulacion])->estado);
        self::assertSame(EstadoTransaccion::REEMBOLSADA, $cobro->conRelacionadas([$reembolso])->estado);
        self::assertSame(EstadoTransaccion::COBRADA, $cobro->conRelacionadas([])->estado);
    }

    public function testDetalleQueTodaviaNoEstaEsNull(): void
    {
        self::assertNull($this->transacciones([[404, ["message" => "not found"]]])->detalle(1, "7009"));
    }

    public function testBusquedaLeeElResumenYElTotal(): void
    {
        $transacciones = $this->transacciones([[201, ["totalCount" => 31, "_embedded" => ["transactionSummaries" => [self::cobro("7001", "250.00"), self::cobro("7006", "80.00")]]]]]);
        $r = $transacciones->buscar(BusquedaTransacciones::desdeQuery(["empresa" => "1"], new \DateTimeImmutable(self::HOY)));

        self::assertSame(31, $r["total"]);
        self::assertSame(["7001", "7006"], array_map(static fn($t) => $t->id, $r["items"]));
        self::assertStringEndsWith("/tss/v2/searches", $this->peticiones[0]["url"]);
        self::assertSame("America/Guatemala", $this->peticiones[0]["cuerpo"]["timezone"]);
        self::assertSame([ClienteCybersource::JSON], $this->peticiones[0]["encabezados"]["accept"], "La búsqueda con hal+json da 406.");
    }

    public function testFechaDelDetalleEnSubmitTimeUTC(): void
    {
        $t = TransaccionesCybersource::transaccion(["id" => "7001", "submitTimeUTC" => "2026-11-29T18:00:00Z"]);

        self::assertSame("2026-11-29 12:00", $t->fecha?->format("Y-m-d H:i"));
    }

    public function testRechazoSinCuerpoJsonDiceElCodigo(): void
    {
        $this->expectExceptionMessage("Cybersource no aceptó la consulta (HTTP 406).");
        $this->transacciones([[406, []]])->buscar(BusquedaTransacciones::desdeQuery(["empresa" => "1"], new \DateTimeImmutable(self::HOY)));
    }

    public function testBusquedaSinPermisoDeLaLlave(): void
    {
        $transacciones = $this->transacciones([[401, ["response" => ["rmsg" => "Authentication Failed"]]]]);

        try {
            $transacciones->buscar(BusquedaTransacciones::desdeQuery(["empresa" => "1"], new \DateTimeImmutable(self::HOY)));
            self::fail("Debía rechazarse.");
        } catch (VentaRechazada $e) {
            self::assertSame("pasarela_credenciales", $e->codigo);
        }
    }

    public function testIdDeTransaccionInvalidoNoSaleALaRed(): void
    {
        $this->expectException(VentaRechazada::class);
        $this->transacciones([])->detalle(1, "../payments");
    }

    public function testDevolverUnaParteVaDirectoAlReembolso(): void
    {
        $transacciones = $this->transacciones([[201, ["id" => "9001", "status" => "PENDING"]]]);

        $d = $transacciones->devolver(1, "7001", Money::GTQ(6250), false);

        self::assertTrue($d->aprobada);
        self::assertSame(TipoDevolucion::REEMBOLSO, $d->tipo);
        self::assertSame("9001", $d->referencia);
        self::assertCount(1, $this->peticiones);
        self::assertStringEndsWith("/pts/v2/payments/7001/refunds", $this->peticiones[0]["url"]);
        self::assertSame("62.50", $this->peticiones[0]["cuerpo"]["orderInformation"]["amountDetails"]["totalAmount"]);
    }

    public function testDevolverElTotalAnulaSiTodaviaSePuede(): void
    {
        $transacciones = $this->transacciones([[201, ["id" => "9002", "status" => "VOIDED"]]]);

        $d = $transacciones->devolver(1, "7001", Money::GTQ(25000), true);

        self::assertSame(TipoDevolucion::ANULACION, $d->tipo);
        self::assertSame("9002", $d->referencia);
        self::assertStringEndsWith("/pts/v2/payments/7001/voids", $this->peticiones[0]["url"]);
    }

    public function testDevolucionRechazadaDiceElMotivo(): void
    {
        $transacciones = $this->transacciones([[400, ["status" => "INVALID_REQUEST", "reason" => "EXCEEDS_AUTH_AMOUNT", "message" => "Amount exceeds"]]]);

        $d = $transacciones->devolver(1, "7001", Money::GTQ(99999), false);

        self::assertFalse($d->aprobada);
        self::assertSame("EXCEEDS_AUTH_AMOUNT: Amount exceeds", $d->mensaje);
    }

    /** @return array<string, mixed> */
    private static function cobro(string $id, string $monto): array
    {
        return [
            "id" => $id,
            "submitTimeUtc" => "2026-11-29T18:00:00Z",
            "clientReferenceInformation" => ["code" => "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b"],
            "orderInformation" => ["amountDetails" => ["totalAmount" => $monto, "currency" => "GTQ"]],
            "paymentInformation" => ["card" => ["suffix" => "1111", "prefix" => "411111", "type" => "001"]],
            "processorInformation" => ["approvalCode" => "831000"],
            "consumerAuthenticationInformation" => ["eciRaw" => "05"],
            "riskInformation" => ["profile" => ["decision" => "ACCEPT"], "score" => ["result" => 12]],
            "applicationInformation" => ["applications" => [
                ["name" => "ics_auth", "rCode" => "1", "rFlag" => "SOK", "rMessage" => "Request was processed successfully."],
                ["name" => "ics_bill", "rCode" => "1", "rFlag" => "SOK"],
            ]],
        ];
    }

    /** @param list<array{0: int, 1: array<string, mixed>}> $respuestas */
    private function transacciones(array $respuestas): TransaccionesCybersource
    {
        $this->peticiones = [];
        $cola = array_map(static fn(array $r) => new MockResponse((string) json_encode($r[1]), ["http_code" => $r[0]]), $respuestas);
        $http = new MockHttpClient(function (string $metodo, string $url, array $opciones) use (&$cola): MockResponse {
            $encabezados = [];
            foreach ($opciones["headers"] as $linea) {
                [$k, $v] = explode(": ", $linea, 2);
                $encabezados[strtolower($k)][] = $v;
            }
            $this->peticiones[] = [
                "metodo" => $metodo,
                "url" => $url,
                "cuerpo" => isset($opciones["body"]) && $opciones["body"] !== "" ? json_decode((string) $opciones["body"], true) : null,
                "encabezados" => $encabezados,
            ];

            return array_shift($cola) ?? throw new \LogicException("Petición inesperada a {$url}");
        });

        $cifrado = new CifradoCredenciales("secreto-app");
        $credencial = new CredencialPago(new Empresa(), "fdn_test", "llave-1", $cifrado->cifrar("fdn-credencial-pago", self::SECRETO));
        $repo = $this->createStub(EntityRepository::class);
        $repo->method("findOneBy")->willReturn($credencial);
        $em = $this->createStub(EntityManagerInterface::class);
        $em->method("getRepository")->willReturn($repo);
        $cliente = new ClienteCybersource($http, new MockClock(self::HOY . " 18:00:00"), AjustesCybersource::fijos(new ConfiguracionCybersource()));

        return new TransaccionesCybersource($cliente, new CredencialesCybersource($em, $cifrado), new DevolucionCybersource($cliente, new NullLogger()), new NullLogger());
    }
}
