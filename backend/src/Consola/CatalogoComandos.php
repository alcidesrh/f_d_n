<?php

declare(strict_types=1);

namespace App\Consola;

/**
 * Los comandos vigentes del proyecto, agrupados por tema (puro). Es un
 * conjunto cerrado, como las capacidades: desde la pantalla solo se corre lo
 * que está aquí, con los parámetros que declara (`argumentos()` valida).
 *
 * - Los de consola (`administrables()`) corren dentro de la aplicación, en el
 *   worker de tareas pesadas.
 * - Los del servidor (`host()`) se muestran para copiarlos: Docker, despliegue
 *   y pruebas no se manejan desde la aplicación.
 *
 * Ya no existen (ADR-056): `app:migrar:todo`, `app:migrar:estaticos`,
 * `make migrar-todo`.
 */
final class CatalogoComandos
{
    /** Cachés que se pueden vaciar desde la pantalla (no `cache.programador`: es el estado del horario). */
    public const POOLS = ['cache.app', 'cache.tablero', 'cache.presencia', 'cache.gps'];

    /** @return list<ComandoAdministrable> */
    public static function administrables(?Tema $tema = null): array
    {
        $todos = [...self::sincronizacion(), ...self::sistema(), ...self::programador()];

        return $tema === null ? $todos : array_values(array_filter($todos, static fn(ComandoAdministrable $c) => $c->tema === $tema));
    }

    /** @return list<ComandoHost> */
    public static function host(?Tema $tema = null): array
    {
        $t = Tema::SISTEMA;
        $s = Tema::SINCRONIZACION;
        $p = Tema::PROGRAMADOR;
        $todos = [
            new ComandoHost('make sincronizar', $s, 'Sincronización', 'Un ciclo de la sincronización a mano (app:sincronizar); el programador la corre cada minuto.'),
            new ComandoHost('make migrate', $t, 'Base de datos', 'Aplica las migraciones pendientes (desarrollo).'),
            new ComandoHost('make migration', $t, 'Base de datos', 'Crea una migración desde el diff de las entidades (make:migration).'),
            new ComandoHost('make migraciones desde=<commit>', $t, 'Base de datos', 'Aplica las migraciones que llegaron después de ese commit, todas o ninguna; se niega si hay pendientes ajenas (lo llama make deploy).'),
            new ComandoHost('bin/console doctrine:schema:create', $t, 'Base de datos', 'Base de desarrollo desde cero (luego make e2e-usuario). No crea los índices ex_* ni nat_*: esos solo los crean las migraciones.'),
            new ComandoHost('make deploy [desde=<commit>]', $t, 'Despliegue', 'git pull y solo lo que cambió: vendor, migraciones, front, página, imagen y reinicio de PHP. desde= retoma uno detenido.'),
            new ComandoHost('make reiniciar', $t, 'Despliegue', 'Recrea backend, worker, worker-pesadas y programador para que tomen el código PHP (unos segundos).'),
            new ComandoHost('make front', $t, 'Despliegue', 'Instala dependencias y compila frontend/dist (sin reiniciar).'),
            new ComandoHost('make pagina', $t, 'Despliegue', 'Compila la página web pública en backend/public/pagina.'),
            new ComandoHost('make vendor', $t, 'Despliegue', 'composer install tras un cambio de composer.lock.'),
            new ComandoHost('make imagen', $t, 'Despliegue', 'Reconstruye las imágenes de producción (solo si cambia un Dockerfile o una extensión de PHP).'),
            new ComandoHost('make dev', $t, 'Docker', 'Levanta el stack de desarrollo.'),
            new ComandoHost('make debug', $t, 'Docker', 'Stack de desarrollo con Xdebug (Caddyfile.dev, sin workers).'),
            new ComandoHost('make b', $t, 'Docker', 'Reconstruye las imágenes de desarrollo.'),
            new ComandoHost('make d', $t, 'Docker', 'Para y quita los contenedores.'),
            new ComandoHost('make sh', $t, 'Docker', 'Shell en el contenedor backend.'),
            new ComandoHost('make logs', $t, 'Docker', 'Logs en vivo.'),
            new ComandoHost('make prod', $t, 'Docker', 'Levanta el stack de producción (lee .env.prod.local).'),
            new ComandoHost('make prod-build', $t, 'Docker', 'Construye las imágenes de producción y levanta el stack.'),
            new ComandoHost('make prod-logs s=<servicio>', $t, 'Docker', 'Sigue los logs de producción de un servicio.'),
            new ComandoHost('make vps', $t, 'Docker', 'Pasa la VPS a desarrollo por el mismo dominio (make prod vuelve).'),
            new ComandoHost('make vps-build', $t, 'Docker', 'Reconstruye las imágenes de desarrollo de la VPS y la levanta.'),
            new ComandoHost('make modo', $t, 'Docker', 'Dice si la VPS corre en dev o en prod.'),
            new ComandoHost('make cc', $t, 'Docker', 'Vacía la caché de Symfony en el contenedor.'),
            new ComandoHost('make entity-setup', $t, 'Docker', 'app:config:sync-metadata dentro del contenedor.'),
            new ComandoHost('make test', $t, 'Pruebas', 'PHPUnit (base _test).'),
            new ComandoHost('make testf F="<filtro>"', $t, 'Pruebas', 'PHPUnit filtrado por nombre.'),
            new ComandoHost('make e2e-usuario', $t, 'Pruebas', 'Crea o reinicia la cuenta de pruebas y escribe .env.e2e.local (solo desarrollo).'),
            new ComandoHost('make -s e2e-token', $t, 'Pruebas', 'Token Bearer de la cuenta de pruebas para curl.'),
            new ComandoHost('make mapas', $t, 'Mapas', 'Prepara el mapa base y el recorte de OpenStreetMap y reinicia Valhalla (la primera vez y cada mes).'),
            new ComandoHost('make valhalla', $t, 'Mapas', 'Levanta Valhalla con el grafo que ya tiene (tras un make down).'),
            new ComandoHost('make valhalla-logs', $t, 'Mapas', 'Sigue los logs de Valhalla.'),
            new ComandoHost('make tareas [t=<código>]', $p, 'Programador', 'Estado de cada tarea; con t= la pone en la cola ya.'),
            new ComandoHost('docker compose restart worker worker-pesadas programador', $p, 'Programador', 'Reinicia el programador y los workers (en desarrollo, tras cambiar un handler).'),
            new ComandoHost('docker compose logs -f programador worker worker-pesadas', $p, 'Programador', 'Sigue lo que hacen el programador y los workers.'),
        ];

        return $tema === null ? $todos : array_values(array_filter($todos, static fn(ComandoHost $c) => $c->tema === $tema));
    }

    public static function buscar(string $comando): ?ComandoAdministrable
    {
        foreach (self::administrables() as $c) {
            if ($c->comando === $comando) {
                return $c;
            }
        }

        return null;
    }

    /**
     * Valida los valores que llegan de la pantalla y arma la entrada del
     * comando (`ArrayInput`). Solo los parámetros declarados.
     *
     * @param array<string, mixed> $valores nombre del parámetro → valor
     *
     * @return array<string, mixed>
     *
     * @throws ComandoRechazado
     */
    public static function argumentos(ComandoAdministrable $c, array $valores): array
    {
        if (!$c->ejecutable) {
            throw new ComandoRechazado(sprintf('«%s» no se corre desde aquí. %s', $c->comando, $c->nota ?? ''), 'comando_no_ejecutable');
        }
        $declarados = [];
        foreach ($c->parametros as $p) {
            $declarados[$p->nombre] = $p;
        }
        foreach (array_keys($valores) as $nombre) {
            if (!isset($declarados[$nombre])) {
                throw new ComandoRechazado(sprintf('«%s» no tiene el parámetro «%s».', $c->comando, $nombre));
            }
        }

        $entrada = ['command' => $c->comando];
        foreach ($c->parametros as $p) {
            $valor = $valores[$p->nombre] ?? null;
            if ($valor === null || $valor === '' || $valor === false) {
                if ($p->requerido) {
                    throw new ComandoRechazado(sprintf('Falta «%s».', $p->etiqueta));
                }
                continue;
            }
            $entrada[$p->nombre] = self::valor($p, $valor);
        }

        return [...$entrada, ...$c->fijos, '--no-interaction' => true];
    }

    private static function valor(ParametroComando $p, mixed $valor): mixed
    {
        $invalido = static fn(string $como) => new ComandoRechazado(sprintf('«%s» debe ser %s.', $p->etiqueta, $como));
        $v = match ($p->tipo) {
            'bool' => $valor === true ? true : throw $invalido('verdadero o falso'),
            'entero' => is_int($valor) || (is_string($valor) && preg_match('/^\d{1,9}$/', $valor) === 1) ? (int) $valor : throw $invalido('un número entero positivo'),
            'fecha' => is_string($valor) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $valor) === 1 && \DateTimeImmutable::createFromFormat('!Y-m-d', $valor) !== false ? $valor : throw $invalido('una fecha AAAA-MM-DD'),
            'opcion' => is_string($valor) && in_array($valor, $p->opciones, true) ? $valor : throw $invalido('una de: ' . implode(', ', $p->opciones)),
            default => is_string($valor) && mb_strlen($valor) <= 200 && preg_match('/^[\w.\\\\:-]+$/u', $valor) === 1 ? $valor : throw $invalido('un texto simple (letras, números, . : - _)'),
        };

        return $p->multiple ? [$v] : $v;
    }

    /** @return list<ComandoAdministrable> */
    private static function sincronizacion(): array
    {
        $t = Tema::SINCRONIZACION;

        return [
            new ComandoAdministrable('app:sincronizar', $t, 'Sincronización', 'Un ciclo de la sincronización', 'Trae los cambios del legado y lleva los de aquí. Con el interruptor apagado no hace nada.', Riesgo::CAMBIA, ejecutable: false, nota: 'Aquí se corre como la tarea «sincronizar_legado» (botón «Correr un ciclo ahora»), con su cerrojo: nunca dos a la vez.'),
            new ComandoAdministrable('app:sincronizacion:interruptor', $t, 'Sincronización', 'Interruptor', 'Enciende, apaga o muestra la sincronización con el sistema anterior.', Riesgo::CAMBIA, [new ParametroComando('accion', 'encender | apagar', 'opcion', opciones: ['encender', 'apagar'])], ejecutable: false, nota: 'El interruptor está al principio de esta pantalla.'),
            new ComandoAdministrable('app:sincronizacion:conciliar', $t, 'Sincronización', 'Conciliar un día', 'Compara boletos y encomiendas de un día entre los dos sistemas. Con «reparar» arregla lo que no necesita decisión: trae lo que falta aquí, lleva encomiendas, anula allá huérfanos FDN: y rehace facturas.', Riesgo::CAMBIA, [
                new ParametroComando('dia', 'Día', 'fecha', 'Por defecto, hoy.'),
                new ParametroComando('--reparar', 'Reparar lo que no necesita decisión'),
            ], fijos: ['-v' => true]),
            new ComandoAdministrable('app:sincronizacion:instalar-legado', $t, 'Legado', 'Instalar o quitar en el legado', 'Crea (o quita) en el SQL Server del legado las tablas sync_* y sus triggers, y copia la URL y la clave de FDN a su sync_config. Solo desde la principal, que queda registrada como tal (ADR-084). Se puede repetir.', Riesgo::PELIGROSO, [
                new ParametroComando('--desinstalar', 'Quitar en vez de instalar'),
                new ParametroComando('--si-falla', 'Si FDN no responde, el legado…', 'opcion', 'Solo cambia este ajuste (no instala).', opciones: ['permitir', 'bloquear']),
                new ParametroComando('--tomar-principal', 'Pasar a ser la principal aunque el legado tenga otra'),
            ]),
            new ComandoAdministrable('app:sincronizacion:instancia', $t, 'Legado', 'Instancias de FDN', 'Las instancias de FDN que leen el legado, cada una con su cola (ADR-084): «lista» las muestra; «alta» empieza a leer desde esta (solo traer); «baja» deja de anotarle cambios a una y borra su cola.', Riesgo::CAMBIA, [
                new ParametroComando('accion', 'lista | alta | baja', 'opcion', opciones: ['lista', 'alta', 'baja']),
                new ParametroComando('nombre', 'Instancia', 'texto', 'Para baja; por defecto, esta.'),
            ]),
            new ComandoAdministrable('app:sincronizacion:borrar-precompras', $t, 'Legado', 'Borrar precompras anuladas', 'Borra aquí las precompras de la página vieja que el legado anuló. Sin «aplicar» solo cuenta.', Riesgo::PELIGROSO, [
                new ParametroComando('--aplicar', 'Borrar (sin esto solo cuenta)'),
            ]),
            new ComandoAdministrable('app:encomienda:legado', $t, 'Migración del legado', 'Tarifas de encomiendas', 'Copia del legado los especiales, la escala de peso, los recargos por distancia y las siglas de estación (ADR-035). Se puede repetir.', Riesgo::CAMBIA, [
                new ParametroComando('--simular', 'Solo mostrar lo que copiaría'),
            ]),
            new ComandoAdministrable('app:acceso:alcance-legado', $t, 'Migración del legado', 'Roles, alcance y usuarios', 'Trae del legado los roles, el alcance (empresas y estaciones) y los usuarios activos (ADR-039): crea roles y asignaciones y desactiva a quien allá está inactivo.', Riesgo::PELIGROSO),
            new ComandoAdministrable('app:geografia:importar', $t, 'Migración del legado', 'Regiones y ciudades', 'Reemplaza el catálogo de regiones y ciudades (dirección de facturación de la página, ADR-041) desde la base de la página anterior, en solo lectura. Usa GEOGRAFIA_ORIGEN_URL del servidor.', Riesgo::CAMBIA),
        ];
    }

    /** @return list<ComandoAdministrable> */
    private static function sistema(): array
    {
        $t = Tema::SISTEMA;

        return [
            new ComandoAdministrable('doctrine:migrations:status', $t, 'Base de datos', 'Estado de las migraciones', 'Versión actual, la última disponible y cuántas faltan.', Riesgo::LECTURA),
            new ComandoAdministrable('doctrine:migrations:migrate', $t, 'Base de datos', 'Aplicar migraciones pendientes', 'Aplica todas las pendientes en una transacción (todas o ninguna). Algunas bloquean tablas mientras crean índices: mejor en horas de poca venta.', Riesgo::PELIGROSO, fijos: ['--all-or-nothing' => true]),
            new ComandoAdministrable('doctrine:schema:validate', $t, 'Base de datos', 'Validar el mapeo', 'Comprueba que las entidades y la base coinciden (ignora los índices ex_* y nat_*, que solo viven en migraciones).', Riesgo::LECTURA),
            new ComandoAdministrable('cache:pool:clear', $t, 'Cachés', 'Vaciar una caché', 'Vacía un pool de caché de la aplicación. La del programador no se ofrece: es el estado de su horario.', Riesgo::CAMBIA, [
                new ParametroComando('pools', 'Caché', 'opcion', requerido: true, opciones: self::POOLS, multiple: true),
            ]),
            new ComandoAdministrable('app:metadata:revisar', $t, 'Metadata', 'Revisar la metadata del cliente', 'Publica una revisión si cambió el schema GraphQL o la configuración de entidades (lo corre el arranque del contenedor).', Riesgo::CAMBIA, [
                new ParametroComando('--sincronizar', 'Antes, sincronizar la configuración con Doctrine'),
            ]),
            new ComandoAdministrable('app:config:sync-metadata', $t, 'Metadata', 'Sincronizar configuración de entidades', 'Crea la configuración inicial, añade los campos nuevos de Doctrine y quita los que ya no existen.', Riesgo::CAMBIA, [
                new ParametroComando('entity', 'Solo esta entidad', 'texto', 'Clase corta, p. ej. Cliente. Vacío: todas.'),
            ]),
            new ComandoAdministrable('app:venta:purgar', $t, 'Mantenimiento', 'Purgar ventas', 'Borra reservas web vencidas y ventas pendientes abandonadas (también lo hace la tarea purgar_venta).', Riesgo::CAMBIA, [
                new ParametroComando('--pendientes-minutos', 'Antigüedad mínima de una venta pendiente', 'entero', 'En minutos.'),
            ]),
            new ComandoAdministrable('app:venta:certificar-pendientes', $t, 'Mantenimiento', 'Certificar facturas pendientes', 'Reintenta certificar las facturas que quedaron pendientes (también lo hace la tarea certificar_pendientes).', Riesgo::CAMBIA, [
                new ParametroComando('--limite', 'Máximo de ventas', 'entero'),
            ]),
            new ComandoAdministrable('app:chat:purgar-archivos', $t, 'Mantenimiento', 'Purgar archivos del chat', 'Borra archivos subidos y no enviados hace más de 24 h.', Riesgo::CAMBIA),
            new ComandoAdministrable('app:croquis:asociar', $t, 'Mantenimiento', 'Asociar croquis', 'Asocia cada bus con el molde (Croquis) de su distribución.', Riesgo::CAMBIA),
            new ComandoAdministrable('app:enclave:geocodificar', $t, 'Mantenimiento', 'Geocodificar enclaves', 'Rellena latitud y longitud de los enclaves buscando su nombre en Nominatim.', Riesgo::CAMBIA, [
                new ParametroComando('--dry-run', 'Solo informar'),
            ]),
            new ComandoAdministrable('app:ruta:kilometros', $t, 'Mantenimiento', 'Kilómetros de las rutas', 'Calcula los km por carretera (Valhalla) y los guarda en parada.km y ruta.kilometros.', Riesgo::CAMBIA, [
                new ParametroComando('--ruta', 'Solo esta ruta (id)', 'entero'),
                new ParametroComando('--dry-run', 'Solo informar'),
            ]),
            new ComandoAdministrable('app:fel:configuracion', $t, 'Proveedores', 'Certificador FEL (Forcon)', 'Muestra o cambia la configuración del certificador.', Riesgo::CAMBIA, ejecutable: false, nota: 'Se administra en su pantalla.', pantalla: 'configuracion-forcon'),
            new ComandoAdministrable('app:fel:credencial', $t, 'Proveedores', 'Credenciales FEL por empresa', 'Guarda las credenciales del certificador de una empresa (por NIT).', Riesgo::CAMBIA, ejecutable: false, nota: 'Lleva secretos: en su pantalla o en la consola del servidor.', pantalla: 'configuracion-forcon'),
            new ComandoAdministrable('app:pago:configuracion', $t, 'Proveedores', 'Pasarela de pago (Cybersource)', 'Muestra o cambia la configuración de la pasarela.', Riesgo::CAMBIA, ejecutable: false, nota: 'Se administra en su pantalla.', pantalla: 'configuracion-cybersource'),
            new ComandoAdministrable('app:pago:credencial', $t, 'Proveedores', 'Comercio de Cybersource por empresa', 'Guarda el comercio de una empresa (por NIT).', Riesgo::CAMBIA, ejecutable: false, nota: 'Lleva secretos: en su pantalla o en la consola del servidor.', pantalla: 'configuracion-cybersource'),
            new ComandoAdministrable('app:push:claves', $t, 'Proveedores', 'Claves de notificaciones push', 'Genera las claves VAPID para .env.local.', Riesgo::CAMBIA, ejecutable: false, nota: 'Imprime una clave privada: solo en la consola del servidor.'),
            new ComandoAdministrable('app:usuario:pruebas', $t, 'Desarrollo', 'Cuenta de pruebas', 'Crea o reinicia la cuenta de pruebas (solo desarrollo).', Riesgo::CAMBIA, ejecutable: false, nota: 'Se corre con make e2e-usuario: escribe .env.e2e.local en el servidor.'),
            new ComandoAdministrable('cache:clear', $t, 'Cachés', 'Vaciar la caché de Symfony', 'Borra la caché compilada del contenedor.', Riesgo::CAMBIA, ejecutable: false, nota: 'En la VPS la caché nace en cada arranque: make reiniciar.'),
        ];
    }

    /** @return list<ComandoAdministrable> */
    private static function programador(): array
    {
        $t = Tema::PROGRAMADOR;

        return [
            new ComandoAdministrable('messenger:stats', $t, 'Colas', 'Mensajes por cola', 'Cuántos mensajes esperan en cada cola de Messenger.', Riesgo::LECTURA),
            new ComandoAdministrable('app:programador:tareas', $t, 'Programador', 'Estado de las tareas', 'Estado de cada tarea; --ejecutar=<tarea> la pone en cola ya.', Riesgo::CAMBIA, ejecutable: false, nota: 'Esta pantalla hace lo mismo y más: ejecutar, detener, pausar y ajustar.'),
            new ComandoAdministrable('messenger:failed:show', $t, 'Colas', 'Ver fallidos', 'Los mensajes que agotaron sus reintentos.', Riesgo::LECTURA, ejecutable: false, nota: 'En la pestaña «Colas» de esta pantalla.'),
            new ComandoAdministrable('messenger:failed:retry', $t, 'Colas', 'Reintentar fallidos', 'Vuelve a poner en su cola los mensajes fallidos.', Riesgo::CAMBIA, ejecutable: false, nota: 'En la pestaña «Colas» de esta pantalla.'),
            new ComandoAdministrable('messenger:failed:remove', $t, 'Colas', 'Descartar fallidos', 'Borra mensajes fallidos.', Riesgo::CAMBIA, ejecutable: false, nota: 'En la pestaña «Colas» de esta pantalla.'),
            new ComandoAdministrable('messenger:consume', $t, 'Colas', 'Consumir colas', 'Lo corren los contenedores programador (scheduler_fdn), worker (async tareas) y worker-pesadas (pesadas).', Riesgo::CAMBIA, ejecutable: false, nota: 'Son procesos de Docker: se reinician con make reiniciar o docker compose restart.'),
        ];
    }
}
