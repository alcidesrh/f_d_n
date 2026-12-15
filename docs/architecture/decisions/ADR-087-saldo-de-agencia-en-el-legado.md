# ADR-087: El saldo de las agencias lo lleva el legado mientras conviven

**Estado:** Aceptada (2026-12-14).

## Contexto

Una venta de prueba desde la app de agencias (ADR-086; venta 191381, boleto 20122722 del legado, agencia 180) mostró dos problemas:

- **Dos saldos que no se hablan.** El de aquí (`Agencia.saldo`, ADR-021/034) quedó congelado tras la migración: no le llegan los depósitos que se acreditan en el legado ni las ventas que las agencias hacen allá (entran como `voucher`, sin movimiento). El que las agencias usan de verdad es el del legado: `estacion.agencia_saldo` y `estacion.agencia_bonificacion` de su estación (tipo 4). Agencia 180 ese día: Q5 370.50 aquí, Q1 850.00 allá.
- **El boleto llegaba al legado sin voucher.** `EscritorLegado` lo escribía como «Voucher Agencia» (`tipo_documento_id = 5`) sin `boleto_voucher_agencia`, sin tipo de pago y sin tocar el saldo de allá. El legado no deja anular ni editar un boleto así (`Boleto::validacionesGenerales`: «Los boletos agencia deben tener definido el voucher.») y, como con las facturas, probablemente tampoco iniciar su salida.

Cómo cobra el legado (datos de 2026-09 a 2026-12): un voucher por boleto, siempre en efectivo y sin factura, con la empresa de la salida y el usuario que vendió; sale entero del saldo o de la bonificación (`bono`); anular el boleto anula el voucher (100 %); una reasignación lleva un voucher nuevo en cero y el del boleto de antes sigue vigente.

Decidido con el dueño el 2026-12-13: manda el saldo del legado.

## Decisión

### En el legado, la venta de agencia se cobra como allí

- `EscritorLegado::ocupar`, en la misma transacción que comprueba los asientos (`cobrarAgencias`): bloquea la fila de la agencia en `estacion`, crea un `boleto_voucher_agencia` por boleto (empresa de la salida, moneda, tipo de cambio, usuario del legado, agencia, `bono`, importe, fecha), descuenta el total y escribe el boleto con su `voucher_agencia_id` y `tipo_pago_id = 1` (efectivo). Si algo falla, allá no queda ni el cobro ni el boleto.
- **De qué bolsa** (`CobroAgencia`): primero el saldo y, si no alcanza, la bonificación; los importes más grandes primero. Cada voucher sale entero de una de las dos; si ninguna alcanza, `SaldoInsuficiente` y la venta se rechaza.
- **Reasignación**: voucher en cero, sin cobro (como allá).
- **Usuario**: el voucher lo exige. Es el del vendedor si existe en el legado (los de agencia migraron con su id) o `SINCRONIZACION_USUARIO_LEGADO`; si no hay ninguno, la venta se rechaza (`usuario_sin_legado`).
- **Salidas que solo existen aquí**: sin boleto allá no hay cobro. Una agencia no puede venderlas mientras el legado lleve el saldo (`salida_sin_legado`, en `VigilanteCambios`).

### Anular devuelve allá lo mismo que aquí

- `EscritorLegado::cambiarEstado` a anulado, si el boleto tiene voucher vigente: lo anula (`fecha_anulacion`, `usuario_anulacion_id`) y devuelve a su bolsa lo que se le devolvió aquí a la agencia, que es el precio del boleto (`VigilanteCambios` y `ExportadorCambios` lo pasan). Así también una reasignación anulada devuelve aunque su voucher sea de cero. Sin boleto aquí (venta no confirmada, conciliación), devuelve el importe del voucher. Un voucher ya anulado no se toca: repetirlo no devuelve dos veces.
- Vale también para los boletos de agencia que vendió el legado y se anulan aquí: antes quedaban con el voucher vigente y sin devolución allá.
- El legado sigue sin poder anular lo que nació aquí (trigger 51001): se anula en FDN.

### Aquí, el saldo sigue al de allá

- `SaldoExterno` (en `App\Venta\Agencia`), implementado por `SaldoAgenciaLegado`: el saldo más la bonificación de la agencia en el legado (uno negativo se ve como cero), solo con la sincronización encendida y en una instancia que escribe allá (ADR-084). Si el legado no responde, 503.
- `SaldoAgencia`, antes de mover el saldo, lo iguala con el de allá con un **ajuste** («Igualado con el saldo del sistema anterior.»); luego cobra la venta o devuelve la anulación como antes, a la par con el legado.
- **Depósitos y ajustes se hacen en el legado**: aquí `depositar` y `ajustar` se rechazan (`saldo_en_legado`) mientras lo lleve el legado; un crédito solo de aquí lo borraría la siguiente igualación. Registrar un depósito sin acreditarlo sigue funcionando aquí, pero el legado no lo ve.
- El **ciclo** de la sincronización iguala cada minuto las agencias que difieren (`SaldoAgencia::igualar`, `saldosAgencia` en el resumen); cada una se vuelve a leer con su fila bloqueada. Así la cabecera de la app, los saldos y el tablero muestran el del legado sin tocar a quien los lee.

## Consecuencias

- Sin migración ni cambios de esquema en ninguno de los dos sistemas: en el legado solo se escriben filas de `boleto_voucher_agencia` y se actualizan `estacion` y `boleto`. No hay triggers en `estacion` ni en `boleto_voucher_agencia`.
- El libro de aquí gana ajustes de igualación: explican lo que la agencia hizo en el legado (depósitos y ventas) entre movimientos de aquí.
- **Con la sincronización apagada**, la venta de agencia cobra solo del saldo de aquí y no llega al legado; al encender, la igualación vuelve el saldo al de allá. Lo vendido mientras tanto hay que cuadrarlo a mano en el legado.
- El usuario de pruebas (`test`) no tiene usuario en el legado: para probar una venta de agencia, usar un usuario de agencia migrado o configurar `SINCRONIZACION_USUARIO_LEGADO`.
- Pendiente: llevar al legado los depósitos que se registran aquí (la pestaña Depósito de la app), para que los supervisores los acrediten allá.
- Cuando el legado se apague, `SaldoAgenciaLegado` devuelve vacío (sincronización apagada) y el saldo de aquí vuelve a mandar, con depósitos y ajustes.
- Pruebas: `CobroAgenciaTest`, `TraduccionTest`, `SaldoAgenciaExternoTest` y, contra un SQL Server de pruebas, `VoucherAgenciaSqlServerTest`.
