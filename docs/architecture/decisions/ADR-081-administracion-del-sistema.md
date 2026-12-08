# ADR-081: Administración del sistema desde la aplicación (programador, sincronización y sistema)

**Estado:** Aceptada (2026-12-07).

## Contexto

El programador de tareas (ADR-044), la sincronización con el legado (ADR-042) y el mantenimiento de la aplicación se manejaban casi todo por consola: `bin/console` dentro del contenedor y `make` en la VPS. La pantalla `/configuracion/programador` solo mostraba el latido de cada tarea y «Correr ahora». La frecuencia y la hora de las tareas estaban fijas en el código (`Tarea`), igual que sus números (cuántos días se guardan las lecturas GPS…). No había forma de pausar una tarea, ver sus corridas anteriores ni los mensajes fallidos sin una terminal.

## Decisión

Tres pantallas en Administración › Sistema, una por tema, sobre un catálogo cerrado de comandos.

### Catálogo de comandos (`App\Consola`)

- `CatalogoComandos` (puro) agrupa por `Tema` (`sincronizacion`, `sistema`, `programador`) todos los comandos vigentes:
  - los de consola (`ComandoAdministrable`: descripción, `Riesgo` —`lectura`, `cambia`, `peligroso`—, parámetros declarados, si se corre desde la pantalla o qué hacer en su lugar);
  - los del servidor (`ComandoHost`: `make …`, `docker compose …`), que solo se muestran para copiarlos. La aplicación no tiene acceso a Docker ni al checkout completo, y no debe tenerlo.
- Desde la pantalla solo se corre lo del catálogo, con los parámetros que declara (`argumentos()` valida tipo, opciones y formato; nada de texto libre que llegue a la consola). Los que llevan secretos (`app:fel:credencial`, `app:push:claves`) o tienen pantalla propia no se corren desde aquí.
- `OperacionesConsola` guarda cada pedido en `operacion_consola` y despacha `EjecutarComando` a la cola `pesadas`. `EjecutarComandoHandler` lo corre en el `worker-pesadas` dentro de la aplicación (`Application` de Symfony, sin shell ni señales propias) y guarda la salida mientras avanza (`SalidaOperacion`). Uno por comando a la vez (409). Un comando que falla no se reintenta solo: queda en `error` con lo que escribió. Uno que el worker dejó a medias queda `interrumpida`.
- Permisos: ver, `config.editar`; correr, la capacidad nueva `sistema.comandos`. Los «peligrosos» se confirman escribiendo su nombre.
- `ConsolaController` (`/api/consola/comandos?tema=`, `/api/consola/operaciones`) y `SistemaController` (`GET /api/sistema`: entorno, PHP, base, tablas más grandes, migraciones del código contra las aplicadas, colas; `InformacionSistema`).

### Programador de tareas (amplía ADR-044)

- `configuracion_tarea` (`AjustesTareas`, `AjusteTarea` validado y puro): por tarea, `activa`, `frecuencia`, `hora` (ancla), `tolerancia` y parámetros. Lo vacío es lo del catálogo. `PlanTarea` es lo efectivo; lo usan el horario, el worker y la pantalla.
- Los parámetros los declara cada `Tarea` (`parametros()`: `antiguedadDias` de las lecturas GPS, `antiguedadHoras` de los archivos del chat, `minutosInicio`/`minutosLlegada` del cierre de salidas) y los lee su handler.
- `Programa` arma el horario con los planes. `RecargarPrograma` (en el contenedor `programador`, cada 15 s) lo rehace si cambió la revisión de los ajustes, sin reiniciar.
- **Pausar**: el worker (`TareasMiddleware`) no corre la que llega por el horario; la pedida a mano (`EjecucionManualStamp`) sí. Una pausada no se da por detenida.
- **Detener**: pausa y quita de la cola `tareas` lo que espera de ella (`ColasMensajes::quitarDeLaCola`). La corrida en marcha termina sola: cortarla a medias dejaría la transacción y el cerrojo en un estado peor.
- Historial: `corrida_tarea`, 14 días, con quién la pidió si fue a mano.
- Colas: mensajes por cola y fallidos (`failed`) para reintentar (vuelven a su cola original) o descartar, como `messenger:failed:retry|remove`.
- Todo pide `config.editar`, como antes.

### Migración y sincronización (amplía ADR-042)

- `AdministracionSincronizacion` + `AdministracionSincronizacionController` (`/api/sincronizacion/administracion`): estado completo y configuración del servidor sin secretos; lo del legado aparte (`/legado`: conexión, triggers, interruptor y lo que espera allá, si la clave coincide); los `sync_cambio` de aquí (reintentar vuelve los intentos a cero, descartar los da por procesados); correr un ciclo o un barrido ya (como tareas, con su cerrojo); `si_falla` del legado.
- Los comandos largos (conciliar, instalar o quitar en el legado, precompras, tarifas de encomiendas, roles y usuarios, geografía) van por el catálogo.
- La migración masiva sigue fuera (ADR-056): la pantalla lo dice.

### Frontend

- `/administracion/programador` (reemplaza `/configuracion/programador`, que redirige), `/administracion/sincronizacion` y `/administracion/sistema`. Enlaces en la caja «Sistema» de la administración (migración `Version20261207120000`).
- `features/programador-tareas/`, `features/sincronizacion-admin/` y `features/sistema/`. Lo común en `shared/consola/` (`ComandosPanel`, `OperacionDialog`, `ComandosServidor`). Reglas puras con tests en `core/programador/`, `core/consola/`, `core/sistema/` y `core/sincronizacion/administracion.ts`.

## Consecuencias

- Las tablas nuevas existen solo tras la migración. Sin ellas, todo cae a lo del catálogo (`to_regclass`): un worker que toma el código antes de migrar sigue funcionando.
- Despliegue y Docker siguen en la VPS. Si se quisiera correrlos desde la aplicación, haría falta un agente en el host con su propia autorización; no se hizo a propósito.
- Correr `doctrine:migrations:migrate` desde la pantalla es posible (todas o ninguna, `sistema.comandos`, confirmación). `make deploy` sigue siendo el camino normal.
- `cache:pool:clear` no ofrece `cache.programador`: es el estado del horario.
