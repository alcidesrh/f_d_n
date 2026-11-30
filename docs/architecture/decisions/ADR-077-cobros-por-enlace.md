# ADR-077: Cobros por enlace

**Estado:** Aceptada (cobra con la pasarela y el 3-D Secure de [ADR-021](ADR-021-venta-de-asientos.md), factura con el
certificador de la venta y usa las capacidades con alcance de [ADR-039](ADR-039-accesos-con-alcance.md))

## Contexto

El sistema solo cobra con tarjeta lo que vende en la página: las compras (`PagoWeb`) y sus modificaciones
(`ModificacionCompra`). Un cobro que no es de boletos se hace hoy fuera del sistema. Se pide:

- una capacidad nueva con una pantalla donde se elige:
  - la empresa (Rosita por defecto);
  - un margen de tiempo: un entero (1 por defecto) en minutos, horas (por defecto), días o meses;
  - «Crear factura»: si se marca, los datos del titular que pide el certificador. Por defecto es consumidor final,
    como al vender un boleto, y lo que se escriba no se guarda como cliente;
- un botón que genera un enlace público válido durante ese margen;
- el enlace abre un formulario con lo mínimo para pagar. El pago va a la empresa elegida y no tiene que ver con
  boletos ni clientes;
- con «Crear factura», el pago se certifica.

Lo que se confirmó al pedirlo (2026-11-29):

- **Cómo se paga:** con tarjeta, por Cybersource con 3-D Secure y el comercio de la empresa elegida. No es un aviso de
  transferencia bancaria.
- **Quién pone el monto y el concepto:** quien paga, en el formulario.
- **Cuántos pagos admite un enlace:** uno solo.

## Decisión

### Términos

- **Enlace de cobro** (`EnlaceCobro`): lo que genera quien tiene la capacidad. Lleva:
  - un token al azar;
  - la empresa que cobra y hasta cuándo vale;
  - si se factura, y a quién.

  Se paga una sola vez.
- **Pago por enlace** (`PagoEnlace`): cada intento de pagarlo. Se guarda uno por intento, igual que `PagoWeb` en una
  compra, así queda rastro de los rechazos y de los que quedaron sin respuesta del banco.

### Capacidad

`pago.enlace`: «Generar enlaces de cobro con tarjeta (pagos sueltos a una empresa, con o sin factura)».

- Va en el área «Página web» del editor de roles, con alcance por empresa, como `pago.ver`.
- Sirve para generar, ver y anular los enlaces de las empresas de su alcance, y para reintentar su factura.

### Modelo

**`EnlaceCobro`:**

- `token`: un UUID v4, único. Es lo único que identifica el enlace en la URL y no se puede adivinar, como el token de
  un carrito.
- `empresa` y `expira`.
- `vigencia`: el margen tal como se eligió (p. ej. «2 horas»), para mostrarlo.
- `facturar`, y el titular: `receptorNit`, `receptorNombre` y `receptorCorreo` (este es opcional).
- `creadoPor` y `creado`.
- `anulado` y `anuladoPor`.
- `pago`: el intento aprobado.
- `factura`, `estadoFacturacion` (`no_aplica`, `pendiente`, `certificada`) y `errorFacturacion`.

El titular se guarda en el enlace porque la factura se certifica al pagar, que puede ser horas después. «No se
persisten» quiere decir que no crea ni cambia un `Cliente`. La `Factura` guarda el receptor como en una venta.

**`PagoEnlace`:**

- `enlace`.
- `estado`: `autenticacion`, `aprobado`, `rechazado`, `reembolsado` o `reembolso_pendiente`.
- `monto` y `concepto`.
- Quien paga: nombre, apellido, correo y teléfono.
- La tarjeta: solo su marca y sus últimos 4 dígitos.
- La pasarela: `referenciaPasarela` (única), `autorizacion`, `mensaje` y `estadoPasarela`, que guarda el paso de 3-D
  Secure.

Ninguna de las dos tablas guarda datos de la tarjeta.

### Vigencia

`expira` es la hora de generarlo más el margen (`Vigencia`).

- Un mes es un mes de calendario. Si el día no existe en el mes de llegada, el enlace vence el último día de ese mes:
  el 31 de enero más un mes es el 28 o 29 de febrero, no el 3 de marzo.
- El margen es de 1 en adelante y no puede pasar de 12 meses.

Un enlace está **vigente** si no se anuló, no se pagó y no ha llegado `expira`. Se revisa al empezar un intento. Un
intento que ya está en 3-D Secure puede terminar aunque el enlace venza mientras tanto, porque el banco le da unos
minutos.

### Cobro

Lo público va en `/api/publico/cobros/{token}`, con el límite por IP de los pagos de la página:

- `GET`: la empresa, hasta cuándo vale, en qué estado está, a quién se factura y el monto máximo.
- `POST …/pago`: el pago, con sus pasos de 3-D Secure.
- `GET …/huella`: la huella del dispositivo.

El cobro (`CobroPorEnlace`) sigue a `CompraWeb`:

- El primer paso crea el `PagoEnlace` y llama a la pasarela. La referencia del comercio es el token del enlace y la
  descripción es el concepto.
- Los pasos de 3-D Secure siguen el último intento. La página reenvía la tarjeta en cada paso.

Antes de cobrar se revisa:

- que el enlace esté vigente;
- que el monto esté entre Q 1.00 y Q 999,999.99;
- que el concepto no esté vacío (hasta 120 caracteres).

Si se factura a CF, el monto tiene que ser menor que Q 2,500.00. La SAT no deja facturar más a consumidor final, y el
formulario lo dice antes de pagar.

Lo que pasa después:

- **Aprobado:** se bloquea el enlace y queda pagado con ese intento.
  - Si otro intento ya lo pagó (dos pestañas a la vez), este cobro se devuelve en el momento. Queda `reembolsado`, o
    `reembolso_pendiente` si la pasarela no acepta la devolución, y la página lo dice.
  - Así un enlace nunca cobra dos veces.
- **Rechazado:** 402, con el motivo del banco. Se puede volver a intentar.
- **Sin respuesta del banco** (`PagoIncierto`): el intento queda `rechazado`, con el aviso de la página: antes de
  intentar de nuevo, revise si su tarjeta tiene el cargo.

### Factura

`Facturador::certificarEnlace()` certifica una FACT de un solo renglón:

- **Renglón y total:** el concepto, por el monto pagado.
- **Emisor:** quien factura las ventas en línea de la empresa (`EmisorEnLinea`, hoy La Pionera y Maya de Oro como
  Rosita), porque es un cobro en línea con el comercio de esa empresa.
- **Establecimiento:** el de la empresa sin estación.
- **Referencia interna:** `FDN-ENLACE-{id}`. El certificador no repite un código, así que un reintento no emite dos
  facturas.

Si el certificador falla después de cobrar, el dinero manda: el enlace queda pagado y su factura `pendiente`.
`CertificacionPendientes` la reintenta cada 10 minutos, como las de las ventas web, y la pantalla deja reintentarla
a mano.

El titular se revisa al generar el enlace, no al pagar:

- Con NIT, el nombre de la factura es la razón social de la SAT.
- Si la SAT no conoce el NIT, el enlace no se genera.
- Si la SAT no responde, queda el nombre que se escribió.

### Pantallas

**«Cobros por enlace»**, en `/pagos/enlaces` (`features/pago/EnlacesCobroPage.vue`):

- el formulario: empresa, margen y unidad, «Crear factura» y el titular (NIT con su consulta a la SAT, nombre y
  correo);
- el enlace recién generado, con «Copiar»;
- los últimos enlaces de la empresa. Cada uno muestra su estado (vigente, pagado, vencido o anulado) y, si se pagó, el
  monto, el concepto, quién pagó, la autorización y la factura. Desde ahí se copia, se anula o se reintenta la factura.

**El formulario público**, en la página web: `/:idioma/cobro/:token` (`CobroPagina.vue`), sin indexar. El enlace que
se copia es `/pagina/cobro/{token}`, que abre en el idioma del navegador. Lleva:

- la empresa, hasta cuándo vale y a nombre de quién sale la factura;
- monto y concepto;
- nombre, apellido, correo y teléfono;
- la tarjeta y su dirección, como en el pago de boletos.

Al terminar muestra la autorización y, si ya se certificó, el PDF de la factura.

Los menús son datos: después de desplegar, el administrador agrega «Cobros por enlace» en Configuración › Menús.

## Fuera de alcance

- **Verlos y devolverlos desde «Transacciones con tarjeta»** (ADR-075). Hoy salen ahí como una transacción sin
  compra del sistema, y sin devolución. Para devolverlos habría que anular también su factura.
- **La conciliación** (ADR-076) tiene que cruzar también `PagoEnlace`. Si no, estos cobros saldrán como «cobro sin
  compra».
- **Un correo a quien paga** con el comprobante.
- **Que quien genera el enlace fije el monto, y enlaces de varios pagos.** Se decidió que no por ahora.

## Consecuencias

- Hay una segunda forma de cobrar con tarjeta, aparte de las compras. Lo que ADR-075 y ADR-076 cruzan con
  `PagoWeb`, ahora también tiene que mirar `PagoEnlace`.
- El enlace se puede compartir: quien lo tenga puede pagarlo mientras esté vigente, pero solo una vez.
- Hacer un intento no cuesta nada, porque el monto lo pone quien paga. El límite por IP de los pagos evita que alguien
  pruebe tarjetas con un enlace.
- Una factura de un enlace no tiene venta ni cliente. Los reportes de venta no la cuentan; es un ingreso aparte.
