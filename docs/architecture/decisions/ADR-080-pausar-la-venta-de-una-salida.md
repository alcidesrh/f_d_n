# ADR-080: Pausar la venta de una salida

**Estado:** Aceptada (2026-12-06).

## Contexto

A veces hay que dejar de vender una salida sin anularla: se está por cambiar el bus, falta confirmar la ruta, se quiere guardar el cupo, hay un problema en la carretera. Anular la cancela (y solo se puede sin boletos vivos que mover); no había forma de quitarla de la venta y devolverla después.

## Decisión

- `Salida.ventaPausada` (bool, por defecto falso). Se pausa y reanuda desde «Más acciones» del listado de salidas (`PUT /api/gestion-salidas/{id}/venta { pausada, motivo? }`, `GestionSalidas::pausarVenta`), con `salida.editar` sobre su empresa y solo con la salida programada o abordando.
- **Pausada, no se ofrece ni se vende en ningún canal**:
  - Estaciones y agencias: no sale en `GET /api/venta/salidas` (`ConsultaVenta::salidasDeEstacion(..., conVentaPausada: false)`), salvo para quien tiene `salida.editar`, que la ve marcada «Venta pausada» para poder reanudarla; si alguien la tiene abierta, el detalle dice por qué (`noVendible`) y vender la rechaza (`ReglasVenta::motivoNoVendibleEnTaquilla`).
  - Página web: no sale en la búsqueda (`salidasEnLinea`) y `exigirVendibleEnLinea` la rechaza al reservar y pagar.
  - Por las mismas reglas tampoco se **reasigna** a ella, ni se le pasa una compra web en «Mis compras» (cambio de asiento o salida, agendar un viaje pospuesto).
  - Sistema anterior (ADR-042): mientras se sincroniza, el apartado que pide el legado antes de vender responde 409 y el legado no guarda el boleto.
- **Lo vendido no cambia**: los boletos siguen valiendo, se chequean, anulan o trasladan (ADR-079) como siempre. Las encomiendas siguen viéndola.
- Bitácora de la salida: `venta_pausada` y `venta_reanudada` (con el motivo si se dio). Las taquillas con la salida abierta reciben el aviso de ocupación (Mercure) y la vuelven a pedir.
- Se ve en el listado de salidas y en «Ver» (etiqueta «Venta pausada»).
- **El mismo menú en la venta**: «Más acciones» de una salida es un componente (`features/salida/AccionesSalida.vue`) que usan `/salidas` y la lista de `/venta` (columna ⋮ para quien tiene `salida.ver`; la venta lo baja aparte, sin cargarlo para quien solo vende). Desde la venta pide la fila de la salida a `GET /api/gestion-salidas/{id}` y agrega «Ver croquis y resumen».

## Consecuencias

- La pausa es por salida: no se propaga a las futuras idénticas.
- Con la sincronización caída y `si_falla = 'permitir'`, el legado puede vender una salida pausada aquí (como cualquier asiento en ese caso).
