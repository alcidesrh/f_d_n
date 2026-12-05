# ADR-078: El cliente pospone su viaje en «Mis compras» y lo agenda después

**Estado:** Aceptada (amplía ADR-059; usa el estado `pospuesto` del dashboard, ADR-037)

## Contexto

Quien compraba en la página podía cambiar la hora, la ruta o el asiento de un viaje (ADR-059), pero
tenía que elegir la nueva salida en el momento. Si todavía no sabía cuándo iba a viajar, solo el
personal podía posponer la compra desde el dashboard (`GestionCompraWeb::posponer`). Además, «Mis
compras» desde otro dispositivo pedía esperar un enlace por correo.

## Decisión

### Posponer y agendar (`App\Venta\EnLinea\Modificacion\AgendaCompras`)

- **No hay estado nuevo.** Un asiento pospuesto por el cliente queda en `pospuesto`, el mismo del
  dashboard: libera el asiento, conserva la venta, su factura y el cobro de la tarjeta. En la
  página se muestra como «Pendiente».
- **Posponer** (`POST /api/publico/mis-compras/viajes/{id}/posponer`, `{ boletos: [id…] }`): el
  cliente marca qué asientos pospone (al menos uno; con uno solo va marcado). Solo boletos emitidos y
  hasta `ConfiguracionPagina::posponerMinutos` antes de la salida (la hora en la parada donde sube;
  120 por defecto; se configura en `/venta-en-linea` → Configuración). Es independiente de las
  reglas de la modificación: se puede posponer aunque las modificaciones estén cerradas o agotadas.
- **Agendar** (`POST …/viajes/{id}/agendar`, `{ cambios: [{ boleto, salida, trayecto?, asiento }] }`):
  cada pospuesto pasa a otro asiento de una salida de la misma empresa que se venda en línea, al
  **mismo precio** que se pagó (precio en línea de hoy, con el recargo). Sin cobro ni reembolso, sin
  penalización y sin contar como modificación del asiento. El pospuesto queda `reasignado` y el nuevo
  nace en la misma venta con `reasignadoDe`. La factura y la transacción no cambian (no se reemite
  aunque cambien la salida o el asiento). Se envía de nuevo el boleto por correo.
- El agendado no tiene plazo: el pospuesto se agenda aunque su salida original ya haya pasado.
- La modificación de ADR-059 ignora los pospuestos (se agendan, no se modifican).

### Listado

`GET /api/publico/mis-compras` trae `pendientes` (los pospuestos de cada venta, aparte y primero) y
cada viaje próximo dice si se puede posponer (`posponible`, `limitePosponer`, y por boleto). Una venta
con asientos pospuestos y otros no sale en los dos grupos.

### Acceso desde otro dispositivo con el ID del boleto

`POST /api/publico/mis-compras/acceso/boleto` (`{ correo, id }`) entrega la llave al instante si el ID
(el que trae el PDF arriba a la derecha, «ID 00012345»: el id de la venta) es de una compra en línea
de ese correo. Se pide el correo además del ID porque los ID son correlativos: con el ID solo,
cualquiera recorrería las compras de todos. Responde igual si el ID no existe o es de otro correo, y
lo limita el mismo limitador que el formulario de contacto. El enlace por correo sigue disponible.

La confirmación de la compra explica cómo posponer o cambiar la fecha y muestra el ID del boleto.

## Consecuencias

- Un asiento pospuesto que nunca se agenda queda cobrado y facturado: el cliente no lo anula ni lo
  reembolsa (ADR-059); si hace falta, el personal lo anula desde el dashboard.
- Si las tarifas suben, puede que el cliente no encuentre un asiento del mismo precio: tendrá que
  pedir ayuda al personal (la reasignación de taquilla también exige el mismo precio).
- La factura sigue describiendo el viaje original (fecha y asiento).
- La sincronización con el legado ya traduce `pospuesto` (lo envía como cancelado, 6).
