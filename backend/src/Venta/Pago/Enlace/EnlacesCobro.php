<?php

declare(strict_types=1);

namespace App\Venta\Pago\Enlace;

use App\Entity\Base\PersonaBase;
use App\Entity\EnlaceCobro;
use App\Entity\Empresa;
use App\Entity\Enum\EstadoFacturacion;
use App\Entity\PagoEnlace;
use App\Entity\Usuario;
use App\Venta\Boleto\DatosBoleto;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Facturacion\CertificacionFallida;
use App\Venta\Facturacion\ConsultaContribuyente;
use App\Venta\Facturacion\Facturador;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;

/**
 * «Cobros por enlace» (ADR-077), del lado de quien tiene `pago.enlace`:
 * generar un enlace, ver los de una empresa, anular uno sin pagar y
 * reintentar la factura de uno pagado. Quién puede, lo decide el controlador.
 */
final class EnlacesCobro
{
    public const LIMITE = 50;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly ConsultaContribuyente $contribuyentes,
        private readonly Facturador $facturador,
        private readonly ClockInterface $reloj,
    ) {}

    /**
     * @param TitularFactura|null $titular null = sin factura
     *
     * @throws VentaRechazada si la SAT no conoce el NIT
     */
    public function generar(Usuario $usuario, Empresa $empresa, Vigencia $vigencia, ?TitularFactura $titular): EnlaceCobro
    {
        if ($titular !== null && $titular->nit !== "CF") {
            // Con NIT, la factura sale a nombre de la razón social de la SAT; si no responde, se queda lo escrito.
            try {
                $nombre = $this->contribuyentes->nombreDeNit($titular->nit);
            } catch (CertificacionFallida) {
                $nombre = false;
            }
            if ($nombre === null) {
                throw new VentaRechazada("La SAT no reconoce ese NIT. Revíselo o use CF.", "factura_nit");
            }
            if (is_string($nombre) && $nombre !== "") {
                $titular = $titular->conNombre($nombre);
            }
        }
        $ahora = $this->reloj->now();
        $enlace = new EnlaceCobro($empresa, $ahora, $vigencia->expira($ahora), $vigencia->texto(), $usuario, $titular?->toArray());
        $this->em->persist($enlace);
        $this->em->flush();

        return $enlace;
    }

    /** @return list<EnlaceCobro> los últimos de la empresa, el más nuevo primero, con su pago, su factura y quién los hizo */
    public function de(Empresa $empresa): array
    {
        return $this->em->createQueryBuilder()
            ->select("e", "p", "f", "c", "a")
            ->from(EnlaceCobro::class, "e")
            ->leftJoin("e.pago", "p")
            ->leftJoin("e.factura", "f")
            ->leftJoin("e.creadoPor", "c")
            ->leftJoin("e.anuladoPor", "a")
            ->where("e.empresa = :empresa")
            ->setParameter("empresa", $empresa)
            ->orderBy("e.creado", "DESC")
            ->addOrderBy("e.id", "DESC")
            ->setMaxResults(self::LIMITE)
            ->getQuery()
            ->getResult();
    }

    /**
     * El último intento de cada enlace sin pagar, en una consulta.
     *
     * @param list<EnlaceCobro> $enlaces
     *
     * @return array<int, PagoEnlace> por id del enlace
     */
    public function ultimosIntentos(array $enlaces): array
    {
        $ids = array_values(array_map(static fn(EnlaceCobro $e) => $e->getId(), array_filter($enlaces, static fn(EnlaceCobro $e) => $e->getPago() === null)));
        if ($ids === []) {
            return [];
        }
        $ultimos = $this->em->createQuery(
            "SELECT p FROM App\\Entity\\PagoEnlace p WHERE p.id IN (SELECT MAX(q.id) FROM App\\Entity\\PagoEnlace q WHERE IDENTITY(q.enlace) IN (:ids) GROUP BY q.enlace)",
        )->setParameter("ids", $ids)->getResult();
        $porEnlace = [];
        foreach ($ultimos as $p) {
            $porEnlace[(int) $p->getEnlace()->getId()] = $p;
        }

        return $porEnlace;
    }

    /** @throws VentaRechazada si ya se pagó */
    public function anular(EnlaceCobro $enlace, Usuario $usuario): void
    {
        $estado = $enlace->estado($this->reloj->now());
        if ($estado === EnlaceCobro::ESTADO_PAGADO) {
            throw new VentaRechazada("Este enlace ya se pagó: no se puede anular.", "enlace_pagado", 409);
        }
        if ($estado !== EnlaceCobro::ESTADO_ANULADO) {
            $enlace->anular($usuario, $this->reloj->now());
            $this->em->flush();
        }
    }

    /**
     * Vuelve a pedir la factura de un enlace pagado cuya factura quedó pendiente.
     *
     * @throws VentaRechazada si no hay nada que certificar o el certificador falla
     */
    public function facturar(EnlaceCobro $enlace): void
    {
        if ($enlace->getEstadoFacturacion() !== EstadoFacturacion::PENDIENTE) {
            throw new VentaRechazada("Este enlace no tiene factura pendiente.", "sin_factura_pendiente", 409);
        }
        try {
            $this->facturador->certificarEnlace($enlace);
        } catch (CertificacionFallida $e) {
            $enlace->setErrorFacturacion($e->getMessage());
            $this->em->flush();
            throw new VentaRechazada("El certificador no emitió la factura: " . $e->getMessage(), "certificacion", 502);
        }
        $this->em->flush();
    }

    /**
     * Una fila de la lista: el enlace, su estado y, si se pagó, el pago y la
     * factura; si no, el último intento rechazado (para saber qué pasó).
     *
     * @return array<string, mixed>
     */
    public function fila(EnlaceCobro $enlace, string $url, ?PagoEnlace $ultimoIntento = null): array
    {
        $ultimo = $enlace->getPago() ?? $ultimoIntento;
        $factura = $enlace->getFactura();
        $usuario = static fn(?Usuario $u) => $u !== null ? (PersonaBase::nombreCompletoDe($u->getNombre(), $u->getApellido()) ?: $u->getUsername()) : null;

        return [
            "id" => $enlace->getId(),
            "url" => $url,
            "estado" => $enlace->estado($this->reloj->now()),
            "vigencia" => $enlace->getVigencia(),
            "creado" => $enlace->getCreado()->format(\DATE_ATOM),
            "expira" => $enlace->getExpira()->format(\DATE_ATOM),
            "creadoPor" => $usuario($enlace->getCreadoPor()),
            "anulado" => $enlace->getAnulado()?->format(\DATE_ATOM),
            "anuladoPor" => $usuario($enlace->getAnuladoPor()),
            "factura" => $enlace->isFacturar() ? [
                "nit" => $enlace->getReceptorNit(),
                "nombre" => $enlace->getReceptorNombre(),
                "correo" => $enlace->getReceptorCorreo(),
                "estado" => $enlace->getEstadoFacturacion()->value,
                "error" => $enlace->getErrorFacturacion(),
                "serie" => $factura?->getSerie(),
                "numero" => $factura?->getDte(),
                "pdf" => $factura?->getUrlPdf(),
            ] : null,
            "pago" => $ultimo !== null ? self::pago($ultimo) : null,
        ];
    }

    /** @return array<string, mixed> */
    private static function pago(PagoEnlace $p): array
    {
        return [
            "estado" => $p->getEstado()->value,
            "monto" => DatosBoleto::importe($p->getMonto()),
            "concepto" => $p->getConcepto(),
            "pagador" => $p->getNombreCompleto(),
            "correo" => $p->getCorreo(),
            "telefono" => $p->getTelefono(),
            "tarjeta" => sprintf("%s ****%s", ucfirst($p->getMarca()), $p->getUltimos4()),
            "autorizacion" => $p->getAutorizacion(),
            "transaccion" => $p->getReferenciaPasarela(),
            "mensaje" => $p->getMensaje(),
            "fecha" => $p->getActualizado()->format(\DATE_ATOM),
        ];
    }
}
