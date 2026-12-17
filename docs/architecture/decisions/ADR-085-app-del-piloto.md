# ADR-085: App del piloto

**Estado:** Propuesta (2026-12-13).

## Contexto

Los pilotos no entraban al sistema: `Piloto` es un dato del bus (ADR-016), no un `Usuario`. La empresa quiere que el piloto (y el copiloto) tenga en el teléfono sus salidas, los avisos que le manda la empresa, un chat con logística y una forma de reportar lo que le pasa en ruta, y que lo grave le llegue a logística aunque no esté mirando el chat. Decidido con el dueño el 2026-12-13:

- El piloto es el del bus asignado a la salida: el modelo no cambia (ADR-016). El copiloto cuenta como piloto.
- Una APK aparte, solo para pilotos, y es su única vía de entrada. Solo Android.
- Los avisos son de un solo sentido: el piloto no responde.
- Las afectaciones del piloto las atiende logística; lo urgente también llega a administración.
- `ROLE_LOGISTICA` y `ROLE_ADMINISTRACION` ya existen en el servidor (se crearon a mano).

## Decisión

### Acceso

- **Capacidades** del área «Pilotos», por empresa: `piloto.app` (usar la app), `piloto.logistica` (atender sus afectaciones, escribirles, ser su contacto del chat) y `piloto.administracion` (recibir lo urgente, escribirles).
- **`ROLE_PILOTO`** (`piloto.app`). La migración lo crea y suma `piloto.logistica` a `ROLE_LOGISTICA` y `piloto.administracion` a `ROLE_ADMINISTRACION` si existen con esos nombres; no los crea.
- **Cuenta del piloto**: `Usuario.piloto` (uno a uno, único; borrar el piloto deja al usuario sin él). `CuentasPiloto` la crea con `ROLE_PILOTO` en la empresa del piloto (`GET|POST /api/pilotos/{id}/cuenta`).
- **Una puerta en los dos sentidos** (`ReglasAccesoPiloto`, `PuertaPiloto` en `kernel.request`): la APK de pilotos agrega `FDN-Piloto/1` a su User-Agent; con esa marca solo entran usuarios piloto, y un usuario piloto solo entra con ella (403 `codigo: app_piloto`). El navegador o la app del personal no le sirven a un piloto.

### La APK

- El mismo shell de Capacitor (ADR-060) arma dos apps: `FDN_APP=piloto` al sincronizar y `-PfdnApp=piloto` en Gradle dan el paquete `gt.fuentesdelnorte.piloto` («FDN Pilotos»), que abre en `/piloto`. Se instala junto a la del personal. La acción de GitHub compila las dos (`fdn-movil-debug`, `fdn-piloto-debug`).
- El frontend la reconoce por la marca (`core/piloto/app.ts`) y usa `PilotoLayout`: cuatro pestañas (Avisos, Reportar, Salidas, Chat), sin menús ni cabecera del personal. Una ruta que no es de la app lleva a `/piloto`.

### Avisos

- **Automáticos**, por el canal del sistema del chat (ADR-026) y push (ADR-061): al quedar en la tripulación de un bus con salidas programadas, y cuando una salida programada suya se anula o se borra (`VigiaTripulacion` en el flush, `AvisosTripulacion` al terminar la petición, `TextosTripulacion`).
- **A mano**: quien tiene `piloto.logistica` o `piloto.administracion` en la empresa escribe a todos sus pilotos con cuenta o a algunos (`POST /api/piloto/avisos`, pantalla `/pilotos/app`, pestaña «Enviar aviso»). Llega como «Aviso de {autor}».
- La pestaña Avisos muestra el canal del sistema. No tiene para responder.

### Chat

- **Contactos**: un piloto conversa solo con quienes tienen `piloto.logistica` (asignado, no por el rol de sistema) en su empresa; los pilotos no conversan entre sí ni crean grupos (`Directorio`, `AtencionPilotos`).
- **Grupo «Pilotos {empresa}»** por empresa, dirigido y sin dueño (`ChatCanal::pilotos`, clave `pilotos-{empresa}`): miembros los pilotos con cuenta activa (solo leen) y quienes tienen `piloto.logistica` o `piloto.administracion` ahí (escriben). Lo mantiene el sistema (`GrupoPilotos`, `VigiaGrupoPilotos` al cambiar asignaciones, roles, cuentas o la empresa; `app:pilotos:grupos` lo rehace todo). Nadie sale de él ni lo administra a mano. Para escribirle a algunos, el aviso a mano o una conversación directa.

### Calendario

- `GET /api/piloto/salidas?desde&hasta` (hasta 62 días, días de Guatemala): las salidas de los buses donde va de piloto o de copiloto. Pestaña Salidas: calendario del mes con un punto por día con salidas y la lista del día.

### Afectaciones del piloto (sobre ADR-070)

- **Reportar** en cuatro pasos: tipo (bus, externa, pasajeros), la afectación (partes del bus marcadas, o un texto), urgencia («Puede esperar», grave, urgente) y resumen (`POST /api/piloto/afectaciones`, `ReportesPiloto`). Cae sobre el bus que conduce; sin bus, no se puede.
- **Tres tipos nuevos** (`piloto_bus`, `piloto_externa`, `piloto_pasajeros`): sujeto bus, `owner` `piloto.app`, `target` `piloto.logistica`, escalan a `piloto.administracion`.
- **Urgencia propia**: `Afectacion.prioridad` (null = la del tipo) rige la etiqueta, el orden y el ritmo del centinela con los valores sugeridos de esa prioridad; urgente escala desde el primer aviso (administración la recibe enseguida). `Afectacion.partes` guarda las partes marcadas y el aviso del chat las nombra.
- **Alertas que interrumpen**: `TipoAfectacion.alertaModal` (los tres del piloto). Lo grave y lo urgente de esos tipos, abierto, sale en un aviso modal a quien lo atiende (`target`) y, si es urgente, a quien se le escala (`GET /api/afectaciones/alertas`; cuentan los roles asignados, no el de sistema). «Revisar» lleva a la afectación y la da por vista en la sesión; vuelve en el próximo inicio de sesión mientras no se resuelva. Se piden al entrar, cada minuto y al llegar un aviso del sistema. La campana las cuenta.
- Al resolverla, el piloto recibe el aviso de siempre (ADR-070) en su pestaña Avisos.

## Consecuencias

- Hay que poner `/pilotos/app` en un menú con el editor de menús (ADR-049) para que logística y administración la encuentren.
- Notificaciones en la APK de pilotos: registrar la app Android `gt.fuentesdelnorte.piloto` en el mismo proyecto de Firebase y actualizar `google-services.json` (o el secreto `GOOGLE_SERVICES_JSON`) con las dos apps.
- La importación del legado escribe por DBAL y no pasa por los listeners: los avisos de tripulación y el grupo no se enteran de lo que llega por ahí. Una asignación que vence por fecha tampoco dispara la sincronización del grupo. `app:pilotos:grupos` lo pone al día (se puede correr en el programador).
- El calendario usa la tripulación actual del bus, también para salidas pasadas: si el bus cambió de piloto, el anterior deja de ver esas salidas.
- `alertaModal` no tiene control propio en la pantalla de tipos de afectación: lo muestra el CRUD genérico de `TipoAfectacion` cuando el schema del frontend se regenera con los campos nuevos (también `Usuario.piloto`), o se cambia por SQL.
- Un piloto sin bus no puede reportar desde la app; escribe a logística por el chat.
