# ADR-079: Traslado de boletos — cambio de bus por posición y pasar pasajeros a otra salida

**Estado:** Aceptada (2026-12-06). Completa ADR-031. Enmendada el 2026-12-06: también entre empresas, con la factura emitida de nuevo (ver «Entre empresas»).

## Contexto

Con boletos vendidos, ADR-031 solo dejaba cambiar el bus por otro del **mismo molde** (los boletos pasan al mismo número). En la operación es frecuente cambiar el bus de una salida con boletos por otro de **otra distribución** (avería, o un bus más grande para una demanda alta) y pasar clientes de una salida a otra. Hasta ahora eso se hacía reasignando boleto por boleto (ADR-028), que crea boletos nuevos, exige el mismo precio y deja inválido el código QR impreso.

## Decisión

### Dos casos, una pantalla

`/salidas/:id/traslado` (menú «Más acciones» del listado de salidas: «Cambiar bus» y «Pasar pasajeros a otra salida»; también un enlace desde «Editar salida» cuando tiene boletos). Dos croquis: a la izquierda la salida con los boletos que se mueven; a la derecha el bus nuevo (vacío) o la otra salida con sus boletos.

- **Cambiar bus** (`?bus=`): cualquier bus de la misma empresa (con boletos) y con croquis; se avisa si a esa hora está en otro viaje (`AgendaFlota`) y no se puede guardar. Al guardar no puede quedar ningún boleto en el bus anterior.
- **Pasar a otra salida** (`?salida=`): otra salida, programada o abordando, con bus, de una empresa donde el usuario edita salidas. El buscador (`GET …/traslado/salidas`) filtra por **empresa** (al abrir, la de la salida; vacía, todas), **ruta** y **día** (sin día, entre un día antes y dos después de la salida) y dice cuántos boletos de la origen viajan también en cada una. Se pasa en los dos sentidos y se guardan las dos.

Ambas salidas, programadas o **abordando** (la avería suele verse al abordar), sin mirar la hora. Capacidad `salida.editar` sobre cada salida que cambia.

### Acciones (pantalla, reglas puras en `core/traslado/plan.ts`)

- **Seleccionar**: tocar asientos con boletos (o «Seleccionar todos»).
- **Mover**: la selección o, sin ella, todos los que siguen a la izquierda, **por posición** (planta, fila, columna) en el otro bus. Si allí no hay asiento, al más cercano libre (misma planta, distancia, misma clase, número). Si lo hay y está ocupado: en el cambio de bus, al más cercano libre (solo choca con lo ya pasado); entre salidas, **conflicto**: no se mueve y queda marcado con «!».
- **Arrastrar** (ratón o dedo) un asiento sobre otro, de cualquiera de los dos croquis; sobre uno ocupado, **intercambian** (así se resuelven los conflictos). En el teléfono también: tocar un asiento y luego uno libre.
- **Revertir**: todo vuelve a su salida y asiento de antes. Es de la pantalla: lo guardado no se revierte (se haría otro traslado).
- **Guardar** con confirmación. **Generar informe**: tras guardar.

Un asiento puede llevar varios boletos de tramos que no se solapan (A→B y B→C); lo que choca es mismo asiento, misma salida y tramos que se solapan. El tramo depende de la salida: un boleto solo pasa a una salida cuya ruta tiene su trayecto (origen y destino en ese orden). Las **reservas web** vigentes ocupan su asiento y no se mueven; en el cambio de bus pasan al mismo número del bus nuevo si está libre y si no se borran.

### El boleto es el mismo

A diferencia de la reasignación, **no se crea otro boleto**: cambian su asiento, su salida y su tramo (`ordenSube`/`ordenBaja`) en la ruta de la nueva. Su código QR sigue valiendo, la venta y su factura no cambian (salvo entre empresas, abajo), no se cobra ni se devuelve nada y el precio vendido no se recalcula aunque cambie la clase del bus (como en ADR-031).

### Backend (`App\Salida\Traslado`)

- `TrasladoBoletos`: `vista` (los dos croquis, boletos vivos con su tramo en cada salida, reservas), `candidatas` y `guardar`. Valida todo de nuevo en una transacción con las salidas bloqueadas y comprueba la ocupación final con `ReglasTraslado::choques` (puro, con tests).
- `ex_boleto_asiento_tramo` pasa a ser **diferible** (por defecto inmediata, como antes); el traslado la difiere al commit, porque dos boletos que intercambian asiento chocan a mitad de los UPDATE. Si al confirmar choca (una venta en ese instante), no cambia nada y se pide recargar.
- Endpoints: `GET|POST /api/gestion-salidas/{id}/traslado` (`?bus=` o `?salida=`; body `{ bus | salida, movimientos: [{ boleto, asiento, salida }] }`), `GET …/{id}/traslado/salidas`, `GET /api/gestion-salidas/traslados/{traslado}/informe` (PDF).

### Bitácora e informe

- Boleto: operación nueva `trasladado` (`RegistradorBitacora`, cuando cambian asiento o salida sin cambiar el estado) con `deSalida`/`aSalida`, `deBus`/`aBus`, `deAsiento`/`aAsiento`, el identificador del `traslado` y el `modo`. Salida: el `cambio_bus` de siempre más `traslado` y `boletosTrasladados`.
- `InformeTraslado` arma el PDF (`templates/salida/informe_traslado.html.twig`) con las filas de la bitácora de ese traslado (índice `nat_bitacora_traslado`): por boleto, pasajero, documento, trayecto, antes y ahora (salida, bus y asiento), sombreando los que cambiaron de número. Sale igual cada vez que se pida.

### Entre empresas

La factura de una venta la emite la empresa de la salida de sus boletos (`Facturador`), así que una venta no puede quedar repartida entre dos empresas: **pasan todos sus boletos facturables juntos o ninguno** (`ReglasTraslado::ventasPartidas`; la pantalla no deja guardar y lo explica). Por cada venta que cambia de empresa:

1. Antes de la transacción, se **anula su factura** en el certificador (motivo «Traslado de los boletos a una salida de otra empresa»). Si falla, no se traslada nada; las que ya se anularon en ese intento quedan por certificar (de nuevo por la empresa de siempre).
2. En la transacción se vuelve a comprobar (las ventas que cambian tienen que ser las que se anularon; si no, se pide recargar) y la venta queda por certificar: sin factura y sin el número de acceso de contingencia de la empresa anterior. Si la transacción falla, igual que en 1.
3. Ya guardado, se **certifica la factura nueva**, emitida por la empresa de la salida nueva. Si no sale, la venta queda pendiente con su error y la reintenta `app:venta:certificar-pendientes`. La respuesta trae `facturas` con lo que salió.

El cobro no se mueve: el pago en línea (`PagoWeb`) guarda el comercio que cobró y una devolución sale de él, como ya pasaba con un regreso de otra empresa. Lo que la taquilla o la agencia cobró sigue en su caja y su saldo; repartir el dinero entre empresas queda fuera del sistema.

### Sincronización con el legado (ADR-042)

La sincronización no lleva el cambio de asiento: allá el número nuevo seguiría libre y se podría vender dos veces. Mientras esté encendida, un boleto que también está en el legado (`legacyId`) **solo puede quedar en el mismo número y la misma salida** (como el cambio por molde de ADR-031); si no, el guardado se rechaza con la lista y la pantalla lo advierte desde que abre.

## Consecuencias

- El cambio de bus por molde de «Editar salida» (ADR-031) sigue: es el caso sin decisiones; el traslado cubre el resto.
- Las salidas que existen en los dos sistemas no aprovechan el traslado con renumeración hasta que se apague la sincronización (o se enseñe a llevar el asiento al legado).
- El ticket impreso conserva el número de antes: el informe es el aviso al pasajero.
