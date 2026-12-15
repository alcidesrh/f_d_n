# Sincronización con el legado (temporal)

Mantiene iguales este sistema y el legado (TerminalOmnibus, SQL Server)
mientras las estaciones se mudan. Diseño y límites: [ADR-042](../../../docs/architecture/decisions/ADR-042-sincronizacion-temporal-con-el-legado.md).

| Pieza | Qué hace |
| --- | --- |
| `Interruptor` | Encender / apagar (`sync_estado`, copiado a `sync_config` del legado) y el estado del indicador. |
| `Nuevo/VigilanteCambios` | Listener del flush: lleva al legado lo que cambia aquí (el asiento, antes del commit). |
| `Nuevo/EscritorLegado` | Escribe en SQL Server: boletos, estados, clientes, facturas, encomiendas. Lo de agencia, con su `boleto_voucher_agencia` y descontado del saldo de la agencia allá; al anular, lo devuelve (ADR-087). |
| `Nuevo/SaldoAgenciaLegado`, `Nuevo/CobroAgencia` | El saldo de las agencias es el del legado (ADR-087): `SaldoAgencia` iguala el de aquí con él antes de moverlo y en cada ciclo; de qué bolsa (saldo o bonificación) sale cada voucher. |
| `Nuevo/FacturaParaLegado` | Cómo queda allá la factura de una venta de varios boletos: una `factura_generada` por boleto, el total solo en la del de menor id, `boletos_ticket`; anulaciones y reasignaciones; rellena la factura pendiente con que se escribió el boleto. |
| `Nuevo/AltaCliente`, `Nuevo/IdCliente` | Un cliente nuevo se crea primero en el legado y toma su id. |
| `Nuevo/ClientesLocales` | Los clientes creados con la sincronización apagada: al encender se llevan allá y pasan a su id. |
| `Nuevo/ExportadorCambios`, `Nuevo/AlTerminar` | Lo que quedó en `sync_cambio` de aquí, al terminar la petición o en el ciclo. |
| `Legado/ImportadorLegado`, `Legado/ActualizadorBoletos` | Trae lo que anotaron los triggers del legado. De lo que nació aquí, solo lo que el legado todavía le hace (chequeo, tránsito; movimientos de encomienda): los triggers `trg_sync_proteger_*` no le dejan anularlo ni reasignarlo. |
| `Legado/Importacion/` | El motor que escribe aquí una salida del legado con su árbol (bus, ruta, boletos, ventas, facturas, encomiendas) y los puestos y alcances de sus usuarios. Era `App\Migration`; la migración masiva ya se hizo y se quitó (ADR-056). |
| `Legado/ApartadosLegado` | Aparta aquí lo que el legado está por vender (`/api/sincronizacion/legado/*`). |
| `Legado/PrecomprasAnuladas` | Las precompras de la página vieja que el legado anuló no se guardan aquí: borra las que llegan y, con `app:sincronizacion:borrar-precompras --aplicar`, las de antes (ADR-042 §6.1). |
| `Ciclo`, `Conciliador` | La vuelta de cada minuto (trae, lleva, iguala el saldo de las agencias) y la comparación de un día. |
| `BarrerSalidasLegado` | Cada 30 minutos, las salidas del legado que faltan aquí: las trae y deja anotadas las que no pudo. |
| `Legado/Instancias` | Las instancias de FDN que leen el legado (ADR-084): cuál es la principal, si esta puede sincronizar, latido, alta, baja y purga. `ConexionLegado` no deja escribir allá a quien no es la principal (`NoEsPrincipal`). |
| `Legado/sql/*.sql` | Tablas `sync_*` del legado (`instalar.sql`) y sus triggers (`triggers.sql`). |

## Puesta en marcha (por primera vez)

1. Variables de FDN: en producción en `.env.prod.local`, en la raíz del repo (plantilla en `.env.prod.dist`; se aplican con `make prod`, porque `make reiniciar` no vuelve a leer el archivo); en desarrollo y con `make vps`, en `backend/.env.local`.
   - `SINCRONIZACION_CLAVE`: una clave larga al azar (`openssl rand -hex 32`).
   - `SINCRONIZACION_URL_FDN`: la URL de FDN vista **desde el servidor del legado** (p. ej. `https://fdn.ejemplo.com`).
   - `SINCRONIZACION_INSTANCIA`: el nombre de esta instancia en el legado (`vps`; ADR-084). Sin él no sincroniza.
   - Opcional: `SINCRONIZACION_USUARIO_LEGADO`, id de `custom_user` del legado que firma lo que hagan aquí usuarios sin par allá.
   - La conexión al legado es la de siempre (`systemfdn_*`).
2. `bin/console doctrine:migrations:migrate` (tablas `sync_*` de aquí).
3. `bin/console app:sincronizacion:instalar-legado`: tablas y triggers en el legado, y la URL y la clave en su `sync_config`; esta instancia queda como la principal. Los `trg_sync_*` solo anotan ids, en la cola de cada instancia; los `trg_sync_proteger_*` rechazan que el legado anule o reasigne un boleto, su factura o una encomienda `FDN:` (errores 51001–51003; la sincronización sí puede). Se puede repetir: los triggers se alteran sin quitarlos, así que no se pierde nada; espera hasta 10 s si el legado tiene una tabla tomada y si no, falla sin cambiar nada. Se niega sin URL o sin clave, y desde una instancia que no es la principal (`--tomar-principal` la cambia).
4. En el legado: desplegar `src/Acme/SincronizacionFdnBundle` y su línea en `app/AppKernel.php`; limpiar la caché (`php app/console cache:clear --env=prod`). Con el interruptor apagado no hace nada.
5. El ciclo lo corre cada minuto el programador de tareas (ADR-044): basta con que estén arriba `programador` y `worker` (`make tareas` muestra `sincronizar_legado`).
6. Encender: desde el indicador de la cabecera (quien tiene `config.editar`) o `bin/console app:sincronizacion:interruptor encender`.
7. Al día siguiente, y cuando haga falta: `bin/console app:sincronizacion:conciliar -v` (y `--reparar`).

Para un piloto con una estación basta con encenderla: los dos sistemas venden
todo; lo que cambia es dónde trabaja cada estación.

## Actualizar una instalación con el rango de ids

Las versiones anteriores daban ids desde 1.000.000.000 a lo creado aquí. Para pasar a esta:

1. Apagar la sincronización.
2. Desplegar con la migración `Version20261105160000`: los clientes con par en `sync_vinculo` pasan al id del legado y los demás del rango quedan en `sync_cliente_local`. Los usuarios del rango conservan su id.
3. `bin/console app:sincronizacion:instalar-legado`, para el trigger de `cliente`.
4. Encender: los clientes pendientes se llevan al legado. Si no pasan todos, lo dice el aviso y sigue el ciclo.

## Varias instancias: la VPS y la laptop (ADR-084)

Cada FDN que lee el legado es una **instancia** con nombre y su propia cola en el legado (`sync_cola`): los triggers anotan cada cambio a todas las activas, menos a la que lo escribió. Una sola, la **principal** (`sync_config.principal`, hoy `vps`), escribe allá, instala y maneja el interruptor y `si_falla` del legado. Las demás solo traen.

`app:sincronizacion:instancia` las lista con su latido y lo pendiente; `alta` (desde una que solo trae) empieza su cola con lo que la principal aún no procesó; `baja [nombre]` deja de anotarle y borra su cola. La principal da de baja sola a las que pasan 3 días sin latido.

### La laptop, con los datos de la VPS

1. En `backend/.env.local`: `systemfdn_*` del legado de producción, `SINCRONIZACION_SOLO_TRAER=1` y `SINCRONIZACION_INSTANCIA=laptop`. `SINCRONIZACION_CLAVE` y `SINCRONIZACION_URL_FDN` no se usan.
2. Con el stack arriba (`make up`) y SSH a la VPS: `make copia-vps si=1`. Da de alta la instancia, reemplaza la base de aquí por una copia de la de la VPS, la neutraliza (`app:copia:neutralizar`: sin credenciales de Forcon, Cybersource ni correo, sin tokens, push ni mensajes en cola; la sincronización apagada) y aplica las migraciones. Se niega en la VPS y con `scripts/db-remota.sh on`.
3. `make e2e-usuario` y encender (indicador o `interruptor encender`). El indicador dice «Sinc. (solo trae)».

Para ponerla al día después de muchos días apagada (o si la principal la dio de baja), repetir el paso 2. **No** se instala desde la laptop ni se despliega nada en el legado.

En este modo FDN no escribe en el legado fuera de su cola y su fila en `sync_instancia` (`ConexionLegado` rechaza la sentencia), no toca el interruptor del legado, no exporta y la conciliación solo trae; trae también lo que nació en FDN (`FDN:`), como cualquier registro del legado. Encendida no se crean clientes aquí; los que se crearon apagada no se llevan allá y su id puede coincidir con el de otra persona al importar (el interruptor avisa cuántos hay). Lo que vendas aquí queda solo aquí: si el legado vende después el mismo asiento, la importación de esa salida falla y lo muestra el indicador. Mejor no vender en local en salidas de producción.

### Código en las dos

El código llega a la VPS con `make deploy`. Si cambia `instalar.sql` o `triggers.sql` de un modo que la versión anterior del código no entiende, se sube `Instancias::VERSION_ESQUEMA`: desplegar en la VPS, instalar desde ella y actualizar la laptop. Entretanto, la instancia con otra versión no sincroniza y lo dice.

## Actualizar desde la versión 1 (una sola cola, `sync_cambio`)

1. Desplegar el código y poner `SINCRONIZACION_INSTANCIA=vps` en `.env.prod.local` (`make prod`, para que los contenedores la lean).
2. Que ningún otro FDN lea el legado mientras tanto (el de la versión 1 no sabe de colas).
3. Desde la VPS: `app:sincronizacion:instalar-legado`. Lo pendiente de `sync_cambio` pasa a la cola de la principal en una transacción y la tabla se quita; los triggers se alteran sin hueco. El legado y su bundle no cambian.

## Desde la aplicación

Administración › Sistema › «Migración y sincronización» (`/administracion/sincronizacion`, ADR-081) muestra el interruptor, el último ciclo y barrido, la conexión y los triggers del legado, si la clave coincide, la versión, la principal y las instancias con su latido y su cola (ADR-084), la configuración del servidor (sin secretos) y los cambios que esperan ir al legado (reintentar o descartar). Corre un ciclo o un barrido ya, cambia `si_falla` y lanza los comandos de este README (conciliar, instalar o quitar en el legado, precompras…) en el `worker-pesadas`, con su salida en pantalla. Ver pide `config.editar`; actuar, `sistema.comandos`.

## Si algo falla

- **El legado no responde**: aquí no se venden asientos de salidas que existen en los dos sistemas (error «No se pudo confirmar el asiento en el sistema anterior») ni se crean clientes. Lo demás queda en `sync_cambio` y se reintenta. Apagar la sincronización deja vender aquí sin comprobar y crear clientes, que pasan al legado al encender.
- **«Hay N clientes de aquí sin llevar al legado»**: el ciclo no trae nada hasta llevarlos. `SELECT * FROM sync_cliente_local` los muestra; se reintenta en cada ciclo.
- **FDN no responde**: el legado vende igual (`si_falla = permitir`, el defecto) y FDN lo trae al volver; correr luego `app:sincronizacion:conciliar`. Para que el legado no venda sin comprobar: `bin/console app:sincronizacion:instalar-legado --si-falla=bloquear`.
- **«N salidas con boletos del sistema anterior sin traer»**: el barrido no pudo traerlas, casi siempre porque no hay bus que inferir (ADR-027). Se reintentan solas cada 30 minutos; asignarles un bus en el legado las trae en el siguiente ciclo. `app:sincronizacion:interruptor` las lista en `salidasSinTraer`, con su motivo; `make tareas t=barrer_salidas_legado` corre un barrido ya.
- **«Ventas de aquí con su factura sin cuadrar allá»** (conciliación): filas de `factura_generada` que faltan, el total repetido en varias o el `boletos_ticket` que falta. `--reparar` las vuelve a llevar; una que no tiene serie del legado para su empresa queda con los datos del DTE en la observación del boleto y se sigue mostrando.
- **«Los boletos por factura deben tener definido el tipo de pago / una factura»** al iniciar una salida en el legado: el legado exige a todo boleto por factura tipo de pago, tarifa y `factura_generada` (`Boleto::validacionesGenerales`). FDN escribe el boleto con su factura pendiente (`Pendiente de certificar en FDN.`, importe 0, sin DTE) y la rellena al certificarse; los de la página, como la página vieja: por factura, tarjeta de crédito y `pagina_web_reserva_id` = id del boleto aquí. Sin `SINCRONIZACION_USUARIO_LEGADO` la factura pendiente de un boleto sin usuario del legado (los de la página) no se escribe. Para poner al día los boletos de la página que ya están allá:
  ```sql
  INSERT INTO sync_cambio (entidad, registro_id)
  SELECT 'boleto', b.id FROM boleto_asiento b JOIN boleto_venta v ON v.id = b.boleto_venta_id
   WHERE v.canal = 'web' AND b.legacy_id IS NOT NULL ORDER BY b.id;
  INSERT INTO sync_cambio (entidad, registro_id)
  SELECT DISTINCT 'venta', v.id FROM boleto_asiento b JOIN boleto_venta v ON v.id = b.boleto_venta_id
   WHERE v.canal = 'web' AND b.legacy_id IS NOT NULL;
  ```
  El ciclo los lleva (primero los boletos y luego sus facturas).
- **Venta de agencia rechazada** (ADR-087): «Saldo de la agencia insuficiente» es el saldo del legado (saldo y bonificación; cada boleto sale entero de una de las dos); «Su usuario no está en el sistema anterior» pide un usuario de agencia migrado o `SINCRONIZACION_USUARIO_LEGADO`; «Esta salida no está en el sistema anterior» es una salida creada aquí. «Acredite el depósito allá» / «haga el ajuste allá»: mientras el legado lleve el saldo, depósitos y ajustes se hacen en él y aquí se ven en el siguiente ciclo (ajuste «Igualado con el saldo del sistema anterior.»).
- **«Los boletos agencia deben tener definido el voucher»** al anular o editar en el legado un boleto de agencia escrito antes del ADR-087 (sin voucher): anularlo aquí, en FDN. Los escritos desde entonces llevan voucher, pero el legado tampoco los anula (trigger 51001): también se anulan aquí, y el voucher se anula y devuelve solo.
- **Indicador ámbar o rojo**: `bin/console app:sincronizacion:interruptor` muestra el último ciclo, su error y lo pendiente; `SELECT * FROM sync_cambio WHERE procesado_en IS NULL` (aquí) y `SELECT * FROM sync_cola WHERE instancia = 'vps' AND procesado IS NULL` (legado) muestran cada cambio con su error.
- **«No es la principal del legado»** (`NoEsPrincipal`): esta instancia no tiene «solo traer» y la principal es otra. En la laptop falta `SINCRONIZACION_SOLO_TRAER=1`; en la VPS, `instalar-legado --tomar-principal` la vuelve principal.
- **«El legado tiene la versión N y este código espera la M»**: instalar desde la principal (N menor) o actualizar el código de esta instancia (N mayor).

## Cómo se quita

Ver «Cómo se quita» en el ADR-042.
