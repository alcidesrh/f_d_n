# ADR-076: Conciliación diaria de cobros con tarjeta

**Estado:** Propuesta (fase 3 de [ADR-075](ADR-075-transacciones-con-tarjeta.md); usa el programador de
[ADR-044](ADR-044-programador-de-tareas.md), las afectaciones de [ADR-070](ADR-070-afectaciones-y-centinela.md) y las
capacidades con alcance de [ADR-039](ADR-039-accesos-con-alcance.md))

## Contexto

ADR-075 dejó en el sistema la búsqueda, el detalle y los reembolsos de las transacciones con tarjeta. Falta revisar
cada día que lo que Cybersource cobró y devolvió sea lo que el sistema cree que pasó. Hoy nadie lo revisa, y hay casos
que solo se ven así:

- **Un cobro sin compra aquí.**
  - El banco no respondió al cobrar (`PagoIncierto`). La compra queda `rechazado` sin id de transacción, pero el
    cargo pudo hacerse.
  - El análisis de riesgo retuvo el cobro y la anulación automática falló (`PasarelaCybersource::anularOAvisar`).
  - La venta no se registró y el reembolso automático falló (`reembolso_pendiente`).
- **Una compra sin cobro**: alguien anuló el cobro en el Business Center.
- **Un reembolso hecho en el Business Center**, sin `ReembolsoPago`.
- **Un `ReembolsoPago` `incierto`** que nadie revisó.

Para cruzar ya hay referencias en los dos lados:

- La compra y la modificación mandan su token como referencia (`clientReferenceInformation.code`) y guardan el id
  de la transacción (`referenciaPasarela`).
- La anulación y el reembolso (`DevolucionCybersource`) mandan como referencia el id del cobro original.
  `ReembolsoPago` guarda el id de la devolución (`referencia`).

Lo que ofrece la Reporting API de Cybersource (`/reporting/v3/…`, con la misma llave del comercio):

- **Reportes que se bajan**, definidos por tipo (`reportDefinitionName`). Los que importan aquí:
  - `PaymentBatchDetailClass` (Payment Batch Detail): cada cobro y cada reembolso que se mandó al procesador en el
    lote diario.
    - Una anulación no aparece: el cobro anulado no llega al lote (por eso ADR-075 anula antes del cierre).
    - Sus campos estándar no traen monto ni referencia.
  - `TransactionRequestClass` (Transaction Request): toda la actividad de la pasarela, con autorizaciones, rechazos y
    anulaciones.
  - `FundingDetailClass` y `DepositDetailClass`: lo financiado y lo depositado en el banco. Según la guía, que estén
    depende del adquirente y del procesador.
- **Suscripción**: `PUT /reporting/v3/report-subscriptions` crea o cambia una suscripción con nombre único.
  - Lleva el tipo, los campos (`reportFields`), el formato (`application/xml` o `text/csv`), la frecuencia
    (`reportFrequency`, diaria), la zona (`timeZone`) y la hora de inicio (`startTime`, `HHMM`).
  - El reporte diario cubre desde la hora de inicio del día anterior hasta la del día. Está listo dentro de las seis
    horas siguientes.
  - Se permiten hasta 20 suscripciones a la vez.
  - Para Payment Batch Detail, la guía pide empezar una o dos horas después del cierre del lote. Esa hora depende de
    la configuración de cada comercio. En pruebas es medianoche del Pacífico y no se puede cambiar.
- **Descarga**: `GET /reporting/v3/report-downloads?reportName=…&reportDate=…`.
  - `reportDate` es el último día que cubre el reporte.
  - Un reporte sin filas no tiene archivo: la descarga da 404.
- **Estado**: `GET /reporting/v3/reports` busca los reportes generados por periodo y nombre. Cada uno trae su estado:
  `QUEUED`, `PENDING`, `RUNNING`, `COMPLETED`, `NO_DATA` o `ERROR`.
- **Reporte de una vez**: `POST /reporting/v3/reports`, con el mismo tipo y los mismos campos, y un periodo propio
  (`reportStartTime`, `reportEndTime`). Hasta tres a la vez por usuario.
- **Consultas en JSON, sin suscripción**:
  - `GET /reporting/v3/purchase-refund-details` (Purchase and Refund Details): las compras y los reembolsos de un
    periodo.
    - Pagina de 2000 en 2000.
    - Filtra por fecha de la solicitud o por fecha de envío al procesador.
    - Trae el estado de la liquidación y lo financiado.
    - Según la guía, solo está disponible para algunos comercios.
  - `GET /reporting/v3/payment-batch-summaries`: los totales de ventas y reembolsos por moneda y medio de pago.
  - `GET /reporting/v3/net-fundings`: lo financiado, neto de comisiones. También es solo para algunos comercios.
- **Formato**:
  - El XML de Payment Batch Detail tiene un XSD publicado (`/reporting/v3/xsds/BatchDetailReport`).
  - En el CSV, algunos campos juntan varios valores separados por comas (`ics_rcode` = `1,1`).

La documentación no dice:

- cuánto tiempo se guardan los reportes (remite al representante de Cybersource);
- qué permisos del Business Center necesita la llave.

Además se contradice en algunos puntos:

- el formato de `reportDate`: la tabla dice `YYYY-MM-DD` y los ejemplos usan `YYYYMMDD`;
- el nombre del campo de la zona: `timeZone` en la tabla, `timezone` en el ejemplo y en el SDK.

## Decisión

### Fuente: Payment Batch Detail por suscripción

- **Cada comercio tiene su propia suscripción diaria a Payment Batch Detail**, llamada `fdn-conciliacion`.
  - Ese reporte es lo que se mandó al procesador, o sea, lo que de verdad mueve dinero.
  - La guía no lo limita a algunos comercios, como sí hace con Purchase and Refund Details y Net Funding.
  - Hace falta una suscripción propia porque la estándar no trae monto ni referencia.
- **En XML**, porque tiene XSD. Los campos:
  - la solicitud: `RequestID`, `MerchantReferenceNumber`, `TransactionDate`;
  - el lote: `BatchID`, `BatchDate`;
  - el pago: `Amount`, `CurrencyCode` y la aplicación (`ics_bill` es un cobro, `ics_credit` un reembolso);
  - la tarjeta: `CardType`, `AccountSuffix`.

  Los nombres exactos salen de la definición (`GET /reporting/v3/report-definitions/PaymentBatchDetailClass`). No se
  piden nombres, correos ni direcciones.
- **Zona `America/Guatemala`** y `startTime` una o dos horas después del cierre del lote de ese comercio. Así cada
  reporte trae un solo lote.
- **La fecha de una conciliación es la del reporte** (`reportDate`), el día en que termina su periodo.
- **La suscripción la crea el sistema.**
  - `app:pago:conciliacion --suscribir [empresa]` la crea o la pone al día. El `PUT` sirve para las dos cosas.
  - La tarea revisa que exista (`GET /reporting/v3/report-subscriptions/fdn-conciliacion`). Si alguien la borró, la
    vuelve a crear y avisa.
- **Un día sin archivo de la suscripción** (antes de crearla, o mientras estuvo borrada) se pide como reporte de una
  vez, para ese día y con los mismos campos.
- **La fuente queda detrás de una interfaz**, `LotesTarjeta`, como las transacciones de ADR-075:
  - `LotesCybersource`: la suscripción, el estado y la descarga.
  - `LotesSimulados`: arma el lote con `PagoWeb`, `ModificacionCompra` y `ReembolsoPago`, para desarrollo sin red.
  - `LotesActivos`: elige entre las dos según `ConfiguracionCybersource.activo`.

### Tarea

- **`conciliar_tarjeta`** (`App\Venta\Pago\Conciliacion`) corre cada hora.
  - No corre a una hora fija porque el reporte llega hasta seis horas después de su inicio, y el inicio depende del
    cierre del lote de cada comercio.
  - Para cada empresa con comercio, recorre las fechas sin conciliar de los últimos 7 días, hasta hoy.
  - Para cada fecha pide el estado del reporte:
    - `COMPLETED`: lo baja, guarda sus filas y cruza.
    - `NO_DATA`: el día no tuvo lote. Igual cruza, porque una compra que esperaba ese lote falta.
    - `QUEUED`, `PENDING`, `RUNNING` o todavía nada: lo intenta la próxima hora.
    - `ERROR`, o nada siete horas después del fin de su periodo: avisa que el reporte no está.
  - Vuelve a cruzar las diferencias abiertas de los últimos 7 días, porque un lote tardío puede resolverlas.
- **Un comercio que falla no detiene a los demás.** Su error queda en su conciliación y no en el latido de la tarea
  (ADR-044), porque la tarea sí corrió.
- Tolerancia de 3 horas, como `bitacora_diaria`.

### Qué se guarda

- **`ConciliacionTarjeta`**: una fila por empresa y fecha del reporte.
  - Estado: `pendiente`, `sin_lote` (`NO_DATA`), `cruzada` o `error`.
  - Cuándo se bajó, cuántos intentos lleva y el último error.
  - Los totales del día: cobros y reembolsos (cantidad y monto), los de otros sistemas aparte, y sus lotes (`BatchID`).
  - Con estas filas la tarea sabe qué días faltan.
- **`TransaccionLote`**: cada cobro y cada reembolso del reporte.
  - Lleva la empresa, la fecha del reporte, el lote y su fecha, `RequestID` (único por empresa), la referencia, el
    tipo (cobro o reembolso), el monto y la moneda, y la marca y los últimos 4.
  - Guarda con qué se cruzó: la compra (`PagoWeb` o `ModificacionCompra`) y, si es un reembolso, su `ReembolsoPago`.
  - Bajar dos veces el mismo reporte no duplica nada.
- **`DiferenciaTarjeta`**: lo que no cuadra (ver «Diferencias»).
  - Su estado es `abierta`, `resuelta` o `revisada`.
  - `resuelta` es la que se cerró sola: un lote posterior la explicó.
  - `revisada` es la que cerró alguien, con una nota.
- No se guarda el archivo, solo los campos que se usan. Con las filas guardadas se puede repetir el cruce.
- Se guardan sin plazo, porque son pocas filas al día.
  - Es una copia local, la que ADR-075 dejó para cuando hiciera falta. Pero solo guarda lo que entró al lote.
- `ConciliacionTarjeta` y `TransaccionLote` no van a la bitácora campo a campo (ADR-051, `RegistradorCambios`): las
  escribe la tarea y su contenido es el reporte. `DiferenciaTarjeta` sí va: deja quién la revisó y qué escribió.

### Cruce

Cada fila del lote busca su pareja aquí:

- **Un cobro** se busca por su `RequestID` en la `referenciaPasarela` de la compra o de la modificación.
  - Si no la encuentra, busca su `MerchantReferenceNumber` entre los tokens. Así aparecen los cobros que aquí
    quedaron sin respuesta del banco.
- **Un reembolso** se busca por su `RequestID` en la `referencia` de un `ReembolsoPago`.
  - Si no lo encuentra, busca por su `MerchantReferenceNumber`.
  - En un reembolso del sistema, ese campo trae el id del cobro original.
  - En uno hecho en el Business Center, trae lo que ponga el Business Center. Hay que comprobar qué es.
- **Un cobro de otro sistema** es uno cuya referencia no es un token del sistema (un UUID) ni el id de un cobro de
  aquí. Por ejemplo, los de la página anterior o los del terminal virtual.
  - Se suma aparte en el total del día, pero no es una diferencia: es dinero que entró y no nació aquí.
  - Un reembolso, en cambio, siempre se revisa: es dinero que salió.

Del lado del sistema, se espera que estén en el lote:

- Cada compra y cada modificación cobrada, salvo las que tienen una anulación aprobada.
  - Cobrada quiere decir `aprobado`, `completado`, `reembolsado` o `reembolso_pendiente`, con `referenciaPasarela`.
  - Se esperan en el lote de la empresa del comercio que cobró, como en ADR-075.
- Cada `ReembolsoPago` de tipo reembolso, `aprobado` o `incierto`.

Las reglas del cruce son puras, en `ReglasConciliacion`, con su prueba.

### Diferencias

| Tipo | Qué es | Cuándo se detecta |
| --- | --- | --- |
| `cobro_sin_compra` | Un cobro del lote sin una compra cobrada aquí: no hay compra, la compra quedó `rechazado` o tiene una anulación aprobada. El cliente pagó y no tiene boleto. | Al cruzar. |
| `compra_sin_cobro` | Una compra o modificación cobrada aquí que no llegó al lote. | Cuando ya se cruzaron los dos primeros reportes que terminan después del cobro: el de su lote y el siguiente, por si se cobró justo al cierre. |
| `monto_distinto` | El cobro o el reembolso está en los dos lados, pero con otro monto o moneda. | Al cruzar. |
| `reembolso_ajeno` | Un reembolso del lote sin `ReembolsoPago`, porque se hizo fuera del sistema. Se une a su compra por la referencia, si se puede. | Al cruzar. |
| `reembolso_sin_aplicar` | Un `ReembolsoPago` aprobado o incierto que no llegó al lote. | Igual que `compra_sin_cobro`. |

- Una compra `reembolso_pendiente` que llegó al lote cuadra: su reembolso ya lo atiende ADR-075.
- Para una `compra_sin_cobro` se consulta el detalle de la transacción (ADR-075) y se anota por qué falta:
  - se anuló fuera del sistema;
  - está en revisión;
  - no hay rastro.
- **El lote cierra los inciertos.**
  - Un `ReembolsoPago` `incierto` cuyo reembolso llegó al lote pasa a `aprobado`, con el id de la devolución.
  - Una anulación incierta también pasa a `aprobado` si su cobro no llega a los dos reportes siguientes.
  - Lo contrario no se decide solo: queda la diferencia, y la resuelve una persona.
- Una diferencia abierta que un lote posterior explica se cierra sola (`resuelta`), con ese lote. Pasa, por ejemplo,
  cuando un cobro llega tarde.
- Una diferencia no se repite: hay una sola por tipo y por transacción o compra.

### Dónde se ven

- **En una pestaña «Conciliación» de «Transacciones con tarjeta»** (`/pagos/transacciones`), con `pago.ver` y
  alcance por empresa.
  - Por empresa y día muestra el estado del reporte y los totales de cada lote: cobros, reembolsos y neto. Los de
    otros sistemas van aparte.
  - Lista las diferencias, primero las abiertas. Cada una abre su transacción en `TransaccionDialog`, donde ya están
    la compra y el botón «Reembolsar».
  - Tiene un botón «Marcar revisada», que pide una nota.
- **Capacidad nueva `pago.conciliar`**, con alcance por empresa. Sirve para recibir el aviso y marcar revisadas las
  diferencias. Para reembolsar sigue haciendo falta `pago.reembolsar`.
- **El aviso es una afectación (ADR-070)**, no un mensaje del chat.
  - Tipo `diferencia_tarjeta`:
    - sujeto: la empresa;
    - `owner` y `target`: `pago.conciliar`;
    - prioridad grave: escala a las 24 horas y repite cada 4;
    - escalamiento: `afectacion.supervisar`, como el catálogo inicial. Se puede cambiar.
  - La tarea la crea con `Afectaciones::detectar`. Hay una sola abierta por empresa (`clave`
    `diferencia_tarjeta:<empresa>`), con el enlace a la pestaña.
  - El centinela da los avisos por el chat, con push.
  - Se resuelve sola (`resolverDetectada`) cuando la empresa ya no tiene diferencias abiertas.
  - Un reporte que no llegó usa el mismo tipo con otra clave (`diferencia_tarjeta:reporte:<empresa>`). Se resuelve
    cuando llega.
- **Endpoints**, en `Controller/PagosController`:
  - `GET /api/pagos/conciliacion?empresa=&desde=&hasta=`: los días, con sus totales y cuántas diferencias abiertas
    tienen.
  - `GET /api/pagos/conciliacion/{empresa}/{fecha}`: un día, con sus lotes y sus diferencias.
  - `POST /api/pagos/diferencias/{id}/revisar` `{nota}`, con `pago.conciliar`.

### Depósitos

- **No se concilian con el banco.** La conciliación llega hasta el lote: lo que Cybersource mandó al procesador.
  - Lo financiado y lo depositado (`FundingDetailClass`, `DepositDetailClass`, `net-fundings`) dependen del
    adquirente y del procesador. No sabemos si los de las empresas los dan.
  - El depósito llega neto de comisiones y puede juntar varios lotes. Cuadrarlo con el estado de cuenta es trabajo de
    contabilidad.
- Para eso la pestaña da los totales brutos de cada comercio, por lote y por día.
- Si un comercio tiene Funding Detail, `TransaccionLote` puede sumar la fecha y el monto financiado. Eso se decide en
  otro ADR.

## Fuera

- Los contracargos (`ChargebackAndRetrievalDetailClass`) y las comisiones (`FeeDetailClass`). Siguen en el Business
  Center, como en ADR-075.
- La conciliación con el banco (ver «Depósitos»).
- El cuadre entre las dos empresas de un ida y vuelta que cobró una sola (ADR-023).
- Los cobros de otros sistemas: solo se cuentan.
- Las autorizaciones y los rechazos, porque no mueven dinero. Por eso no se usa Transaction Request.
- Los webhooks (ADR-075).
- La conciliación con el legado (ADR-042). Tiene el mismo nombre, pero es otra cosa.

## Plan

Antes de construir hay que comprobar, con el comercio de pruebas y en el Business Center de cada empresa:

- que la llave REST tenga acceso a Reporting (ADR-075 ya lo pide) y pueda crear suscripciones;
- a qué hora cierra el lote cada comercio, para fijar el `startTime`;
- los nombres de los campos en la definición de `PaymentBatchDetailClass` y la forma del XML;
- el formato de `reportDate`, el nombre del campo de la zona y si `America/Guatemala` está entre las zonas de
  Cybersource;
- qué referencia lleva un reembolso hecho en el Business Center;
- si los comercios tienen Purchase and Refund Details y Funding Detail (ver «Alternativas descartadas»).

Fases:

- **Fase 1, el cruce:**
  - `LotesTarjeta` con sus tres implementaciones;
  - en `ClienteCybersource`, `put()` y una descarga que devuelva el cuerpo sin decodificar, con la firma que haya
    entonces (JWT, fase 0 de ADR-075);
  - `ConciliacionTarjeta`, `TransaccionLote` y `DiferenciaTarjeta`, con su migración;
  - `ReglasConciliacion` y sus pruebas;
  - la tarea `conciliar_tarjeta`;
  - `app:pago:conciliacion`, con `--suscribir` y con una fecha para conciliar un día a mano;
  - el cierre de los `ReembolsoPago` inciertos.
- **Fase 2, el aviso y la pantalla:**
  - la capacidad `pago.conciliar`;
  - el tipo de afectación, con una migración que no pise uno que ya exista;
  - los endpoints, la pestaña y «Marcar revisada».
- **Después:**
  - los reportes de una vez para los días sin archivo;
  - lo financiado, si algún adquirente lo da.

## Alternativas descartadas

- **Purchase and Refund Details** (`GET /reporting/v3/purchase-refund-details`).
  - Sería la mejor fuente:
    - es JSON y se pide por periodo, sin suscripción;
    - pagina;
    - trae el estado de la liquidación y lo financiado.
  - Pero según Cybersource solo está para algunos comercios, y no sabemos si los de las empresas lo tienen.
  - Si la prueba muestra que todos lo tienen, reemplaza a la suscripción detrás de `LotesTarjeta`, sin tocar el cruce.
- **La búsqueda de transacciones de ADR-075, día por día.** Da el estado de cada transacción, no lo que entró al lote.
  Además, Cybersource recomienda no buscar en ventanas largas.
- **Transaction Request** (`TransactionRequestClass`). Trae toda la actividad de la pasarela. Para cuadrar el dinero,
  sobra todo lo que no llega al lote.
- **El CSV.** Algunos campos juntan varios valores separados por comas, y el XML de este reporte tiene XSD.
- **Una hora fija cada mañana.** El reporte llega hasta seis horas después de su inicio, y el inicio depende del lote
  de cada comercio. Una corrida a hora fija llegaría o antes de tiempo o tarde.
- **Cruzar en memoria, sin guardar.** No se sabría qué lotes ya se vieron. Un cobro que llega en el lote siguiente
  sería una diferencia falsa, y ninguna diferencia podría cerrarse sola.
- **Guardar el archivo del reporte.** Trae más de lo que se usa, y las filas guardadas bastan para repetir el cruce.
- **Un mensaje predeterminado del chat cada mañana (ADR-045).** Llega una vez y nadie insiste. La afectación avisa
  por el mismo chat, escala si nadie la atiende y queda en la historia.
- **Una afectación por diferencia.** Un mal día serían decenas de avisos. Basta una por empresa, porque la lista está
  en la pestaña.
- **Conciliar con el depósito** (ver «Depósitos»).

## Consecuencias

- Cada comercio tiene una suscripción más en Cybersource, de las 20 que permite.
  - Si alguien la borra en el Business Center, la tarea la vuelve a crear.
  - Los días que quedaron sin archivo no se concilian hasta que estén los reportes de una vez.
- Las diferencias llegan uno o dos días después: el lote es diario, y una compra se da por faltante después de dos
  reportes.
- La conciliación depende de la hora de cierre del lote y del `startTime` de cada suscripción. Si un comercio cambia
  la hora de su lote, hay que mover su `startTime` (`app:pago:conciliacion --suscribir`).
- Los `ReembolsoPago` inciertos se cierran solos cuando el lote lo prueba. Solo hay que revisarlos a mano si queda
  una diferencia abierta.
- `pago.conciliar` no está en ningún rol: hay que dársela a contabilidad o a quien atiende los reclamos. Si nadie la
  tiene, la afectación escala directo (ADR-070).
- Las afectaciones dejan de ser solo de la logística: este es el primer tipo que trata de dinero.
- **Sin probar contra Cybersource.** Los nombres de los campos, la forma del XML, el formato de `reportDate` y la
  zona siguen la documentación, que se contradice en varios puntos. Antes de usarlo en producción hay que probarlo
  con el comercio de pruebas y corregir `LotesCybersource`.

## Fuentes

Consultadas el 2026-11-29.

- Cybersource, *Reporting Developer Guide* (REST): los tipos de reporte, las suscripciones, la descarga, la búsqueda
  de reportes, el reporte de una vez y las consultas en JSON.
  <https://developer.cybersource.com/docs/cybs/en-us/reporting/developer/all/rest/reporting.html>
- Cybersource, *Business Center Reporting User Guide*: las seis horas para generar un reporte, las 20 suscripciones,
  la hora del lote en producción y en pruebas, y la retención.
  <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug.html>. De esa guía:
  - Payment Batch Detail:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/c_Reports_Available_in_the_Business_Center/c_Payment_Batch_Detail.md>
  - La hora de inicio del Payment Batch Detail respecto del lote:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/Creating_Accessing_Downloadable_Reports/c_Modifying_Custom_Report_Subscriptions/Config_Pay_Batch_Detail_Report_Batch_Times.md>
  - Purchase and Refund Details, solo para algunos comercios:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/c_Viewing_On-Demand_Reports/c_Purchase_and_Refund_Details.md>
  - Los reportes financieros dependen del adquirente y del procesador:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/c_Financial_and_Reconciliation_Reports.md>
  - Net Funding:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/c_Financial_and_Reconciliation_Reports/c_Net_Funding.md>
  - Los XSD de los reportes:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/Creating_Accessing_Downloadable_Reports/c_Available_Report_XSDs.md>
  - Los campos con valores compuestos:
    <https://developer.cybersource.com/docs/cybs/en-us/reporting/user/all/ebc/reporting-ug/c_Report_Fields_and_Descriptions/c_Fields_with_Compound_Values.md>
- La documentación de la API en el SDK oficial de PHP (`cybersource-rest-client-php`), con las rutas, los
  parámetros y los modelos:
  - la suscripción, con `PUT /reporting/v3/report-subscriptions`:
    <https://github.com/CyberSource/cybersource-rest-client-php/blob/master/docs/Api/ReportSubscriptionsApi.md>
  - la descarga, con el significado de `reportDate`:
    <https://github.com/CyberSource/cybersource-rest-client-php/blob/master/docs/Api/ReportDownloadsApi.md>
  - el reporte de una vez y la búsqueda, con los estados:
    <https://github.com/CyberSource/cybersource-rest-client-php/blob/master/docs/Api/ReportsApi.md>
  - Purchase and Refund Details:
    <https://github.com/CyberSource/cybersource-rest-client-php/blob/master/docs/Api/PurchaseAndRefundDetailsApi.md>
