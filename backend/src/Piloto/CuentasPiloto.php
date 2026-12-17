<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Acceso\Administracion\AccesoRechazado;
use App\Acceso\Administracion\AdministracionAccesos;
use App\Acceso\Autorizacion;
use App\Acceso\Ubicacion;
use App\Entity\Piloto;
use App\Entity\Role;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * La cuenta con la que un piloto (o copiloto) entra a su app (ADR-085): un
 * usuario ligado al piloto, con `ROLE_PILOTO` en la empresa del piloto.
 * Hace falta poder editar pilotos en esa empresa y poder otorgar el rol
 * (`iam.asignar`, sin escalar: `AdministracionAccesos::otorgar`).
 */
final class CuentasPiloto
{
    public const ROL = 'ROLE_PILOTO';

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly AdministracionAccesos $accesos,
        private readonly Autorizacion $autorizacion,
        private readonly UserPasswordHasherInterface $hasher,
    ) {}

    /** La cuenta del piloto, si tiene. */
    public function de(int $pilotoId): ?Usuario
    {
        return $this->em->getRepository(Usuario::class)->findOneBy(['piloto' => $this->piloto($pilotoId)]);
    }

    /** @return array{id: int, username: string} */
    public function crear(int $pilotoId, string $username, string $password): array
    {
        $piloto = $this->piloto($pilotoId);
        $empresa = $piloto->getEmpresa()?->getId();
        if ($empresa === null) {
            throw new AccesoRechazado('El piloto no tiene empresa: asígnele una antes de crear su cuenta.', 'piloto_sin_empresa');
        }
        if (!$this->autorizacion->puede('piloto.editar', Ubicacion::empresa($empresa))) {
            throw AccesoRechazado::permiso('No puede editar los pilotos de esa empresa.');
        }
        if ($this->de($pilotoId) !== null) {
            throw new AccesoRechazado('El piloto ya tiene cuenta.', 'piloto_con_cuenta', 409);
        }
        $username = trim($username);
        if ($username === '' || mb_strlen($username) > 180) {
            throw new AccesoRechazado('Escriba un nombre de usuario.', 'usuario_invalido');
        }
        if ($this->em->getRepository(Usuario::class)->findOneBy(['username' => $username]) !== null) {
            throw new AccesoRechazado('Ese nombre de usuario ya existe.', 'usuario_repetido', 409);
        }
        if (mb_strlen($password) < 8) {
            throw new AccesoRechazado('La contraseña debe tener al menos 8 caracteres.', 'password_corta');
        }
        $rol = $this->em->getRepository(Role::class)->findOneBy(['nombre' => self::ROL]);
        if ($rol === null) {
            throw new AccesoRechazado('Falta el rol ROLE_PILOTO: corra las migraciones.', 'rol_inexistente', 500);
        }

        $usuario = (new Usuario())
            ->setUsername($username)
            ->setPiloto($piloto)
            ->setActivo(true);
        $usuario->setNombre((string) $piloto->getNombre());
        $usuario->setApellido($piloto->getApellido());
        $usuario->setPassword($this->hasher->hashPassword($usuario, $password));

        // Si el rol no se puede otorgar, la cuenta no queda a medias.
        $this->em->wrapInTransaction(function () use ($usuario, $rol, $empresa) {
            $this->em->persist($usuario);
            $this->em->flush();
            $this->accesos->otorgar((int) $usuario->getId(), [
                'rol' => $rol->getId(),
                'empresas' => [$empresa],
                'estaciones' => null,
                'motivo' => 'Cuenta de la app del piloto',
            ]);
        });

        return ['id' => (int) $usuario->getId(), 'username' => $usuario->getUsername()];
    }

    private function piloto(int $id): Piloto
    {
        return $this->em->find(Piloto::class, $id) ?? throw AccesoRechazado::noExiste('Ese piloto no existe.');
    }
}
