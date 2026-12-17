# ADR-086: App de agencias

**Estado:** Propuesta (2026-12-13).

## Contexto

Las agencias venden boletos sobre todo en la calle, de pie y con el teléfono. La taquilla web (ADR-021) les sirve en un escritorio, pero en el teléfono muestra datos que no ayudan a elegir (bus, empresa, estado interno) y pide pasos que la venta rápida no necesita. El dueño pidió una APK solo para agencias (`ROLE_AGENCIA`), con una interfaz mínima. Decidido con él el 2026-12-13:

- Al primer inicio la agencia elige las rutas en las que vende; se pueden cambiar y valen para todos sus usuarios (todos tienen los mismos privilegios en la app).
- Inicio: día (hoy), ruta (todas las elegidas) e «ida y vuelta»; debajo, las salidas. Luego croquis, detalle (cliente, consumidor final, «Enviar boleto a» opcional) y estado.
- Ida y vuelta = comprar la ida y el regreso en una misma venta.
- Secciones: Ventas (las del día, con filtros, ver y enviar), Registrar depósito y Chat.
- En el chat la agencia habla solo con su gente y con logística de agencias (`ROLE_AGENCIA_LOGISTICA`, ya creado en el servidor).

## Decisión

### La APK y la puerta

- El shell de Capacitor (ADR-060) arma una tercera app: `FDN_APP=agencia` al sincronizar y `-PfdnApp=agencia` en Gradle dan `gt.fuentesdelnorte.agencia` («FDN Agencias»), que abre en `/agencia` y agrega `FDN-Agencia/1` al User-Agent. La acción de GitHub la compila (`fdn-agencia-debug`).
- **Puerta de un solo sentido** (`App\Agencia\ReglasAccesoAgencia`, `PuertaAgencia` en `kernel.request`): con la marca solo entran usuarios con agencia (403 `codigo: app_agencia`). A diferencia de los pilotos (ADR-085), los usuarios de agencia siguen pudiendo usar la web.
- El frontend la reconoce por la marca (`core/agencia/app.ts`) y usa `AgenciaLayout`: cuatro pestañas (Vender, Ventas, Depósito, Chat) y el saldo de la agencia arriba. Una ruta que no es de la app lleva a `/agencia`; el chat no se abre como ventana.

### Rutas de la agencia

- `Agencia.rutas` (muchos a muchos con `Ruta`, tabla `agencia_ruta`, se borra en cascada). No se publica por API Platform.
- `GET|PUT /api/agencia-app/rutas` (`venta.vender`, `App\Agencia\AppAgencia`): las rutas activas con sus siglas (`Siglas`: el alias de la estación o las tres primeras letras) y las elegidas. Sin elegidas, la app abre la pantalla para elegirlas.

### Venta

- Usa la API de venta que ya existe (`/api/venta/*`, canal agencia): salidas del día sin estación (por la hora del origen), croquis, ocupación, cotización y registro. Cobra del saldo de la agencia y no lleva factura electrónica, como en la web. Mientras conviven los dos sistemas, ese saldo es el del legado y la venta se cobra allá con su voucher (ADR-087).
- **Salidas**: solo las de sus rutas (o la elegida), sin canceladas, terminadas ni con la venta pausada (ADR-080), por hora. Cada fila: hora, ruta con los nombres de las estaciones (sin siglas, recortada si no cabe), asientos libres y precio desde; arriba, el día con «Ida y vuelta» al lado y la ruta debajo, a lo ancho; las que ya salieron, llenas o sin tarifa se ven apagadas (`core/agencia/appVenta.ts`).
- **Trayecto**: el del viaje de la lista (de punta a punta de la ruta) o el completo.
- **Ida y vuelta**: después de los asientos de la ida se elige el regreso (la ruta inversa: origen y destino cambiados) en su propio día, no antes del de la ida, y tantos asientos como en la ida. Se registran como dos ventas, cada una con su clave de idempotencia; si el regreso falla, la ida queda vendida y al reintentar no se repite.
- **Detalle**: los viajes, el total, el cliente (`ClienteBuscador` con consumidor final) y «Enviar boleto a», opcional. Con correo, `POST /api/agencia-app/ventas/{id}/correo { correo, otras }` manda el boleto de las dos ventas en un solo correo (`EnviarBoletoPorCorreo`).
- **Estado**: «Boleto enviado a: …» si se envió y «Boleto guardado en ventas» con enlace a la venta.

### Ventas

- `GET /api/agencia-app/ventas?fecha&ruta&usuario`: las ventas de la agencia creadas ese día (hoy por defecto), las últimas primero, con fecha de creación y de salida, ruta en siglas, asientos vivos, usuario y si está anulada, más los usuarios de la agencia para el filtro.
- «Ver» muestra el boleto en pantalla (comprobante, `GET /api/venta/ventas/{id}`): un PDF no se abre dentro del WebView. «Enviar» pide un correo y lo manda con el endpoint de arriba. Solo ventas de la propia agencia.

### Depósito

- El formulario de la web (`RegistrarDepositoForm`, ADR-034) con la agencia del usuario. Exige `agencia.depositar`.

### Chat

- Capacidad nueva `agencia.logistica` (área «Agencias»): ser el contacto de las agencias. La migración la suma a `ROLE_AGENCIA_LOGISTICA` si existe con ese nombre; no lo crea.
- En el chat (`Conversaciones`), un usuario de agencia conversa con los de su agencia y con quienes tienen `agencia.logistica` asignada sin agencia (`LogisticaAgencias`); ya no con administración. Vale también en la web, porque es el mismo chat. El correo interno (`Borradores`) sigue la regla de antes.

## Consecuencias

- Correr las migraciones al desplegar (`agencia_ruta` y la capacidad en `ROLE_AGENCIA_LOGISTICA`). Si el rol no existe con ese nombre, asignar `agencia.logistica` a mano.
- Notificaciones en la APK de agencias: registrar la app Android `gt.fuentesdelnorte.agencia` en el proyecto de Firebase y actualizar `google-services.json` (o el secreto `GOOGLE_SERVICES_JSON`). Sin eso compila y funciona, sin notificaciones.
- Administración deja de ser contacto de las agencias en el chat. Si la necesitan, se les asigna `agencia.logistica`.
- El PDF del boleto no se ve en la app: se ve el comprobante en pantalla o se envía por correo.
- La venta de la app no cobra trayectos intermedios: siempre el viaje completo de la salida.
