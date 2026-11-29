# ADR-075: Transacciones con tarjeta desde el sistema

**Estado:** Aceptada: fases 0, 1 y 2 hechas el 2026-11-29. La 0 (JWT) falta probarla con el comercio de pruebas.
La 3 (conciliación) sigue pendiente.

## Contexto

Hoy el sistema solo le pide dos cosas a Cybersource (ADR-021, ADR-023): cobrar y, si la venta no se pudo registrar,
devolver el cobro en el acto (`PasarelaPago::reembolsar`: anulación y, si ya no se puede, reembolso). Todo lo demás
se hace en el Business Center de cada empresa:

- Buscar una transacción y ver su detalle: 3-D Secure, análisis de riesgo, anulación y reembolsos.
- Devolver el cobro de una compra web con boletos anulados. Anular el boleto (ADR-028) anula su factura pero no
  toca la tarjeta. ADR-028 dejó ese reembolso sin decidir.
- Resolver los pagos en `reembolso_pendiente`: se cobraron sin venta y Cybersource rechazó el reembolso automático.
  Hoy solo dejan un error crítico en el log.
- Cuadrar lo cobrado con lo depositado.

Cada empresa tiene su propio comercio (`CredencialPago`). Hay un Business Center por cada empresa que cobra en
línea, y quien atiende un reclamo necesita usuario en cada uno.

La API REST de Cybersource cubre casi todo eso con la misma llave que ya usamos para cobrar:

- **Búsqueda** (Transaction Search): `POST /tss/v2/searches`, con una consulta por campos (fecha, referencia,
  últimos 4 dígitos, monto, estado).
  - Por defecto busca en los últimos 7 días, y Cybersource recomienda no buscar en ventanas más largas.
  - Desde el 2026-08-19 los comodines solo valen al final del texto y con al menos 3 caracteres antes.
- **Detalle** (Transaction Details): `GET /tss/v2/transactions/{id}`.
  - Trae cada aplicación (`ics_auth`, `ics_bill`, `ics_void`, `ics_credit`…) con su resultado, y las transacciones
    relacionadas.
  - No es en tiempo real: una transacción recién hecha puede dar 404 durante unos minutos.
- **Anulación y reembolso**:
  - La anulación (`…/payments/{id}/voids`) solo vale antes del cierre del lote diario, y el cierre no se puede
    forzar por la API.
  - El reembolso (`…/payments/{id}/refunds`) vale hasta 180 días después. Admite varios parciales hasta
    completar el total.
- **Reportes** (`/reporting/v3/…`): lotes, compras y reembolsos, y depósitos. Se descargan o se reciben por
  suscripción.
- **Webhooks** de pagos: los tiene que activar soporte y exigen cifrado de mensajes (MLE).

No hay API para marcar una transacción como sospechosa, reenviar el recibo, revisar los casos de Decision Manager
ni cerrar el lote.

`ClienteCybersource` solo hace `POST` firmados con HTTP Signature. Cybersource marcó esa firma como obsoleta y pide
pasar a JWT antes de marzo de 2027.

## Decisión

### Cliente

- **Seguimos con el cliente propio, sin el SDK.**
  - `cybersource/rest-client-php` trae muchas dependencias para cuatro rutas.
  - `ClienteCybersource` gana `get()`, que firma sin `Digest`.
  - Cada llamada tiene su propio tiempo de espera: el de las búsquedas (90 s) es más largo que el del cobro.
- **La anulación y el reembolso viven en una sola clase**, `DevolucionCybersource`. La usan la pasarela, para
  los cobros sin venta, y los reembolsos del personal. `PasarelaPago::reembolsar` ahora devuelve la
  `Devolucion`: qué se hizo (anulación o reembolso) y el id que dio la pasarela.
- **La consulta es un servicio aparte de la pasarela**, en `App\Venta\Pago\Transacciones`, con tres clases:
  - `TransaccionesCybersource`: la implementación real.
  - `TransaccionesSimuladas`: lee `PagoWeb` y `ModificacionCompra`, para desarrollo sin red.
  - `TransaccionesActivas`: elige entre las dos según `ConfiguracionCybersource.activo`, como `PasarelaActiva`.

  `PasarelaPago` se queda con lo que necesita el cobro y nada más.
- **Todas las llamadas se autentican con JWT** (fase 0, abajo).
- **No guardamos copia de las transacciones: se consulta a Cybersource en cada uso.**
  - Cybersource es la fuente del estado del dinero. `PagoWeb` y `ModificacionCompra` son la fuente de la venta.
  - Los une la referencia que ya mandamos al cobrar (`clientReferenceInformation.code`, el token del pago o de
    la modificación) y el id de la transacción (`referenciaPasarela`).
- De la tarjeta solo se muestra la marca y los últimos 4 dígitos. Las respuestas no van completas al log; se
  filtran con `paraLog`, como hoy.

### Autenticación con JWT (fase 0)

- **Todas las llamadas, incluido el cobro, van con `Authorization: Bearer <JWT>`.** El JWT va firmado con HS256
  y la llave secreta compartida que ya tiene cada comercio (`CredencialPago`: id del comercio, id de la llave y
  secreto en base64). No hace falta certificado P12 ni llave nueva.
- **`ClienteCybersource::firmar` arma el JWT a mano**, sin dependencias:
  - Encabezado: `{"alg":"HS256","typ":"JWT","kid":<id de la llave>}`.
  - Reclamos:
    - `digest` y `digestAlgorithm: "SHA-256"`, solo si hay cuerpo (un `GET` va sin ellos). El `digest` es el
      SHA-256 del cuerpo tal como se envía, en base64.
    - `iat` y `exp`, en segundos Unix. `exp` es `iat` + 120, el máximo que acepta Cybersource.
    - `request-method` (`POST`, `GET`), `request-host` (el host de la URL de la configuración) y
      `request-resource-path` (la ruta, p. ej. `/pts/v2/payments`).
    - `iss` y `v-c-merchant-id`: el id del comercio.
    - `jti`: un UUID v4 por petición, contra la repetición.
    - `v-c-jwt-version: "2"`.
  - Firma: HMAC-SHA256 de `base64url(encabezado).base64url(reclamos)`, con el secreto decodificado de base64.
    Las tres partes van en base64url sin relleno.
- **Ya no se mandan los encabezados `Signature`, `Digest`, `Date` ni `v-c-merchant-id`.** El comercio va dentro
  del JWT.
- **Donde la guía y el SDK no coinciden, seguimos al SDK.** Es el código que Cybersource publica para JWT con
  `SHARED_SECRET` (PHP 0.0.78 y Python, ambos del 2026-11-12), y en esto los dos coinciden:
  - `request-method` va en mayúsculas (`POST`). La guía lo pide en minúsculas.
  - `digest` es el base64 de los 32 bytes del hash, como el `Digest` de HTTP Signature. El ejemplo de la guía
    codifica el hash en hexadecimal antes del base64.
- **El cifrado de mensajes (MLE) queda fuera.** La guía dice que la actualización de febrero de 2026 también lo
  pide. Pero en el SDK es opcional en todas las rutas que usamos: cobro, `authentication-setups`, anulación,
  reembolso, búsqueda y detalle. Si Cybersource lo vuelve obligatorio, será otra fase.
- La prueba (`CybersourceTest::testFirmaJwt`) compara con dos tokens, uno con cuerpo y otro sin él. Se armaron
  aparte, con la receta de `openssl` de la guía.

Fuentes:

- Guía de Cybersource, «Set Up JWT Message Using Shared Secret Key Pair»:
  <https://developer.cybersource.com/docs/cybs/en-us/platform/developer/all/rest/rest-getting-started/restgs-jwt-shared-secret-intro/restgs-jwt-con-shared-secret-intro.html>
- «Deprecating March 2027: HTTP Signature Messaging»:
  <https://developer.cybersource.com/docs/cybs/en-us/platform/developer/all/rest/rest-getting-started/restgs-http-message-intro.html>
- SDK de PHP, `JsonWebTokenGenerator.php`, `PayloadDigest.php` y `ApiClient::callAuthenticationHeader`:
  <https://github.com/CyberSource/cybersource-rest-client-php/blob/1f5ec03a7c072f342d4b131efcb2341fbbdf2a1b/lib/Authentication/Jwt/JsonWebTokenGenerator.php>
- SDK de Python, `authenticationsdk/jwt/Token.py`:
  <https://github.com/CyberSource/cybersource-rest-client-python/blob/ec0fada0e1fa5923c41284fa2cde05889274cd3d/authenticationsdk/jwt/Token.py>

### Búsqueda y detalle (fase 1)

- **Capacidad `pago.ver`, con alcance por empresa** (ADR-039).
  - La empresa que cuenta es la dueña del comercio que cobró. En un ida y vuelta es la de la ida (ADR-023).
- **`GET /api/pagos/empresas`** da las empresas de su alcance que tienen comercio (con la pasarela simulada,
  todas) y si en cada una puede devolver.
- **`GET /api/pagos/transacciones`** busca transacciones (`BusquedaTransacciones`).
  - **Una empresa por búsqueda.** Juntar varios comercios no deja paginar con un solo orden.
  - Filtros:
    - rango de fechas: un día por defecto, siete como máximo;
    - la referencia (el token de la compra o de la modificación) o el id de la transacción;
    - últimos 4 dígitos;
    - monto.

    No se filtra por estado ni por código de autorización: cada fila ya dice su estado, y los nombres de esos
    campos en la consulta no se pueden comprobar sin el sandbox.
  - Pagina con el `limit` y el `offset` de Cybersource, de 25 en 25.
  - Cada fila dice si la transacción tiene una compra aquí y cuál es.
- **`GET /api/pagos/transacciones/{empresa}/{id}`** da el detalle:
  - las aplicaciones traducidas a un estado: autorizada, cobrada, anulada, reembolsada en parte, reembolsada en
    total o rechazada;
  - 3-D Secure y análisis de riesgo;
  - las transacciones relacionadas;
  - la compra local, si la hay y es de ese comercio;
  - si la transacción es una anulación o un reembolso pedido desde aquí, esa devolución y su cobro.

  Si una transacción reciente da 404, no se muestra como error, sino como «Todavía no está disponible en
  Cybersource; intente en unos minutos».
- **Pantalla «Transacciones con tarjeta»** en `/pagos/transacciones` (`features/pago/`), en el menú según la
  capacidad (ADR-049). El detalle es `shared/pago/TransaccionDialog`: las relacionadas se abren en el mismo
  diálogo. En «Venta en línea» hay un enlace a la pantalla, y el detalle de cada compra abre su transacción a
  quien tenga `pago.ver`.
- Lo une todo `ConsultaTransacciones`. Los reembolsos y el tope están en `Reembolsos`, y la regla pura del tope
  en `ReglasReembolso`.

### Reembolsos (fase 2)

- **Anular el boleto no reembolsa la tarjeta.** El reembolso es una acción aparte. Pide la capacidad
  `pago.reembolsar`, con alcance por empresa, y un motivo obligatorio. Esto decide lo que ADR-028 dejó abierto.
- **Solo se reembolsan transacciones que tienen una compra aquí.** Lo que se puede reembolsar de una compra es:
  - Todo lo cobrado, si el pago quedó `reembolso_pendiente` (se cobró sin venta).
  - En los demás casos, lo cobrado por sus boletos anulados (tarifa más recargo), menos lo ya reembolsado.

  Con ese tope la factura queda en orden sin nota de crédito, porque los boletos anulados ya anularon la suya
  (ADR-028). Reembolsar sin anular boletos queda fuera.
- **El monto decide si se anula o se reembolsa**, igual que hoy en `PasarelaCybersource::anular`.
  - Si es el total, se intenta primero anular, porque así el cargo no llega al estado de cuenta. Si el lote ya
    cerró, se reembolsa.
  - Si es una parte, se reembolsa directamente.
- **`ReembolsoPago` registra cada intento**, una fila por intento, con:
  - la empresa y el id de la transacción original;
  - la compra (`PagoWeb` o `ModificacionCompra`);
  - el tipo (anulación o reembolso) y el id que devuelve Cybersource;
  - el monto, el motivo, el usuario y la fecha.

  Su estado es `enviado`, `aprobado`, `rechazado` o `incierto`:
  - La fila se escribe como `enviado` antes de llamar a Cybersource, con la compra bloqueada (`FOR UPDATE`). Así
    dos personas no reembolsan lo mismo.
  - Si Cybersource no responde, la fila queda `incierto`. La pantalla pide revisar el detalle antes de
    reintentar: las transacciones relacionadas muestran si el reembolso salió.
  - Los reembolsos automáticos de `CompraWeb` y `ModificacionCompras` también escriben su fila, sin usuario,
    para que cuenten en el tope.
  - La bitácora diaria (ADR-051) registra cada fila campo a campo, sin código adicional.
- Un pago `reembolso_pendiente` que se reembolsa desde aquí pasa a `reembolsado`.
- **`POST /api/pagos/transacciones/{empresa}/{id}/reembolso`**, con `{monto, motivo}`. En el detalle, el botón
  «Reembolsar» muestra el tope y de dónde sale.

### Conciliación (fase 3)

- Una tarea del programador (ADR-044) baja cada mañana, de cada comercio, el reporte de compras y reembolsos del
  día anterior. Lo cruza con `PagoWeb`, `ModificacionCompra` y `ReembolsoPago`, y avisa de lo que no cuadra:
  - cobros sin compra aquí;
  - compras sin cobro;
  - montos distintos;
  - reembolsos que no hizo el sistema.
- Los detalles se deciden en su propio ADR cuando llegue el momento: dónde se ven las diferencias, si se guardan
  y qué pasa con los depósitos.
- Los webhooks quedan para después. Con la búsqueda y el reporte diario no hacen falta.

## Fuera

- Siguen en el Business Center: marcar una transacción como sospechosa, reenviar el recibo, los casos de
  Decision Manager, el cierre del lote y los contracargos.
- La captura aparte y el reverso de la autorización: el cobro ya captura en el mismo paso (`capture: true`).
- El crédito sin transacción original (`/pts/v2/credits`).
- Las transacciones que no nacieron aquí, como las de la página anterior: aparecen en la búsqueda, pero no se
  pueden anular ni reembolsar desde aquí.
- El reembolso parcial sin anular boletos, porque necesitaría una nota de crédito.
- El reembolso por el cliente desde «Mis compras» (ADR-059).

## Plan

Las fases 1 y 2 se hicieron el 2026-11-29. Con la pasarela simulada se probaron la búsqueda, el detalle, el
reembolso parcial con el tope, el total de un cobro sin venta y los rechazos.

- **Fase 0, JWT.** La firma pasa de HTTP Signature a JWT en todas las llamadas, incluido el cobro, antes de marzo
  de 2027. Se hizo el 2026-11-29, sin el sandbox. Falta probar con el comercio de pruebas de cada empresa
  (`https://apitest.cybersource.com`):
  - Un cobro completo con 3-D Secure (`authentication-setups` y `payments`). Si responde 401, revisar primero
    `request-method` en minúsculas y luego el `digest` (ver arriba).
  - Una anulación y un reembolso (`DevolucionCybersource`).
  - Una búsqueda y un detalle. El detalle es un `GET`, sin `digest`.
  - Que la llave REST de cada empresa sea de secreto compartido y que Cybersource la acepte con JWT. Según la
    guía, es la misma llave («Key» y «Shared Secret» del Business Center).
  - Que el reloj del servidor esté en hora: el JWT vale dos minutos.

  Si el sandbox rechaza el JWT y no hay tiempo de corregirlo, se revierte el commit y se vuelve a HTTP Signature,
  que sirve hasta marzo de 2027.
- **Fase 1, búsqueda y detalle:**
  - `get()` en `ClienteCybersource`;
  - `Transacciones` con sus tres implementaciones;
  - la capacidad `pago.ver`;
  - los dos endpoints;
  - la pantalla y el enlace desde la compra web.
- **Fase 2, reembolsos:**
  - `ReembolsoPago`, con su migración;
  - la capacidad `pago.reembolsar`;
  - el cálculo del tope;
  - el endpoint y el botón;
  - las filas de los reembolsos automáticos.
- **Fase 3, conciliación:** su propio ADR y la tarea del programador.

Antes de la fase 1 hay que hacer dos cosas:

- Confirmar en el Business Center de cada empresa que su llave REST tiene acceso a Transaction Search y a
  Reporting.
- Probar con el comercio de pruebas. El entorno de desarrollo no llega al sandbox (ADR-021).

## Alternativas descartadas

- **El SDK oficial de PHP.** Ya trae la firma resuelta, JWT incluido. Pero suma muchas dependencias y su API
  generada no se parece al resto del código, para las pocas rutas que usamos.
- **Una copia local de las transacciones**, sincronizada por una tarea o por webhooks.
  - Daría búsquedas rápidas y de más de 7 días.
  - Pero duplica lo que Cybersource ya guarda, y habría que mantenerla al día.
  - La compra local ya tiene el id para ir directo al detalle. Si un día hace falta la copia, puede salir de la
    conciliación.
- **Reembolsar al anular el boleto.** Quien anula en taquilla con `boleto.anular` estaría decidiendo sobre el
  dinero sin darse cuenta. Además, la política de devolución (penalización, plazos) no es la misma que la de
  anular. Por eso el reembolso se ofrece después, con su propia capacidad.
- **Webhooks desde el principio.** Piden que soporte los active y exigen MLE. La conciliación diaria cubre lo
  mismo con un día de retraso.

## Consecuencias

- El Business Center queda para pocas personas. Los reclamos del día a día se atienden desde el sistema, con
  alcance por empresa y con bitácora.
- Las búsquedas dependen de cuánto tarde Cybersource y de su ventana de 7 días. Una transacción de hace unos
  minutos puede no aparecer todavía.
- Con la fase 2 el sistema mueve dinero por orden de un usuario:
  - `pago.reembolsar` debe darse a pocas personas;
  - el tope se valida en el backend, no en la pantalla.
- Los pagos en `reembolso_pendiente` dejan de necesitar el Business Center.
- **Sin probar contra Cybersource.** Los campos de la consulta (`submitTimeUtc`,
  `clientReferenceInformation.code`, `paymentInformation.card.suffix`, `orderInformation.amountDetails.totalAmount`,
  `id`) y la forma de las respuestas siguen la documentación. Antes de usarlo en producción hay que probarlo con
  el comercio de pruebas y corregir lo que no coincida (`TransaccionesCybersource`).
- La firma ya es JWT (fase 0). Según Cybersource, después de marzo de 2027 HTTP Signature deja de servir,
  también para cobrar. Hasta probarla con el comercio de pruebas, la fase 0 tampoco está probada contra
  Cybersource.
