<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Acceso\Capacidad;
use App\Chat\AvisosChat;
use App\Entity\ChatCanal;
use App\Entity\Empresa;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;

/**
 * El grupo «Pilotos {empresa}» del chat (ADR-085), uno por empresa con
 * pilotos: dirigido y sin dueño. Son miembros los usuarios de piloto activos
 * de la empresa (solo leen) y quienes los atienden en ella (`piloto.logistica`
 * y `piloto.administracion`, que escriben). Se pone al día solo, al terminar
 * cualquier cambio de usuarios, pilotos o accesos (`VigiaGrupoPilotos`), y con
 * `app:pilotos:grupos`.
 */
final class GrupoPilotos
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly AtencionPilotos $atencion,
        private readonly AvisosChat $avisos,
    ) {}

    /**
     * Todos los grupos: crea los que faltan y pone al día los demás (también
     * el de una empresa que se quedó sin pilotos, que queda solo con quienes
     * escriben).
     *
     * @return int cuántos grupos cambiaron
     */
    public function sincronizarTodos(): int
    {
        $this->atencion->olvidar();
        $empresas = $this->em->createQuery(
            "SELECT DISTINCT e FROM App\Entity\Empresa e WHERE e.id IN (
                SELECT IDENTITY(p.empresa) FROM App\Entity\Usuario u JOIN u.piloto p WHERE u.activo = true)",
        )->getResult();
        $porId = [];
        foreach ($empresas as $e) {
            $porId[(int) $e->getId()] = $e;
        }
        $existentes = $this->em->createQuery("SELECT c FROM App\Entity\ChatCanal c WHERE c.clave LIKE 'pilotos-%'")->getResult();
        $cambiaron = 0;
        foreach ($existentes as $canal) {
            $id = (int) substr((string) $canal->getClave(), strlen("pilotos-"));
            $empresa = $porId[$id] ?? $this->em->find(Empresa::class, $id);
            unset($porId[$id]);
            if ($empresa !== null && $this->sincronizar($empresa, $canal)) {
                ++$cambiaron;
            }
        }
        foreach ($porId as $empresa) {
            if ($this->sincronizar($empresa)) {
                ++$cambiaron;
            }
        }

        return $cambiaron;
    }

    /** @return bool si el grupo cambió */
    public function sincronizar(Empresa $empresa, ?ChatCanal $canal = null): bool
    {
        $empresaId = (int) $empresa->getId();
        $canal ??= $this->em->getRepository(ChatCanal::class)->findOneBy(["clave" => ChatCanal::clavePilotos($empresaId)]);
        $nombre = self::nombre($empresa);

        /** @var list<Usuario> $pilotos */
        $pilotos = $this->em->createQuery(
            "SELECT u FROM App\Entity\Usuario u JOIN u.piloto p WHERE p.empresa = :empresa AND u.activo = true",
        )->setParameter("empresa", $empresaId)->getResult();
        $quieren = [];
        foreach ($pilotos as $u) {
            $quieren[(int) $u->getId()] = [$u, false];
        }
        foreach ([Capacidad::PILOTO_LOGISTICA, Capacidad::PILOTO_ADMINISTRACION] as $cap) {
            foreach ($this->atencion->de($cap, $empresaId) as $u) {
                $quieren[(int) $u->getId()] = [$u, true];
            }
        }
        if ($canal === null) {
            if ($pilotos === []) {
                return false;
            }
            $canal = ChatCanal::pilotos($empresaId, $nombre);
            $this->em->persist($canal);
        }

        $plan = self::plan($canal, $quieren);
        if ($canal->getNombre() !== $nombre) {
            $canal->setNombre($nombre);
            $plan['cambio'] = true;
        }
        if (!$plan['cambio']) {
            return false;
        }
        $ultimo = $canal->getId() === null ? 0 : (int) $this->em->createQuery("SELECT MAX(x.id) FROM App\Entity\ChatMensaje x WHERE x.canal = :canal")
            ->setParameter("canal", $canal)->getSingleScalarResult();
        foreach ($plan['salen'] as $u) {
            $canal->quitar($u);
        }
        foreach ($quieren as [$u, $emisor]) {
            if ($canal->miembro($u) === null) {
                $canal->agregar($u, $ultimo);
            }
            $canal->miembro($u)?->setEmisor($emisor);
        }
        $this->em->flush();
        $this->avisos->avisar(array_values(array_unique([...$plan['antes'], ...array_keys($quieren)])), "canal", ["canal" => $canal->getId()]);

        return true;
    }

    public static function nombre(Empresa $empresa): string
    {
        return "Pilotos " . ($empresa->getNombreCorto() ?? $empresa->getNombre() ?? (string) $empresa->getId());
    }

    /**
     * Qué cambia entre los miembros directos de `$canal` y los que deben estar.
     *
     * @param array<int, array{Usuario, bool}> $quieren usuario → [usuario, emisor]
     *
     * @return array{cambio: bool, salen: list<Usuario>, antes: list<int>}
     */
    private static function plan(ChatCanal $canal, array $quieren): array
    {
        $cambio = false;
        $salen = [];
        $antes = [];
        foreach ($canal->getMiembros() as $m) {
            if (!$m->esDirecto()) {
                continue;
            }
            $id = (int) $m->getUsuario()->getId();
            $antes[] = $id;
            if (!isset($quieren[$id])) {
                $salen[] = $m->getUsuario();
                $cambio = true;
            } elseif ($m->esEmisor() !== $quieren[$id][1]) {
                $cambio = true;
            }
        }
        if (array_diff(array_keys($quieren), $antes) !== []) {
            $cambio = true;
        }

        return ['cambio' => $cambio, 'salen' => $salen, 'antes' => $antes];
    }
}
