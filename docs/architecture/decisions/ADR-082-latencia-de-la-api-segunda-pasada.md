# ADR-082: Latencia de la API, segunda pasada: schema GraphQL en memoria, listas sin uniones por fila y tope en el total de boletos

**Estado:** Propuesta

## Contexto

Mismo objetivo que ADR-046: p95 de toda petición por debajo de 200 ms. Medido con el kernel `prod` arrancado una vez (como un worker de FrankenPHP), 15 peticiones por endpoint, sobre ~60 endpoints REST y GraphQL y una base de prueba con el volumen de ADR-056 (1,3 millones de boletos con su fecha de venta hasta 10 días antes de la salida, 1 millón de ventas, 800 mil clientes, 92 mil salidas, 590 mil horarios de parada). Cinco pasaban de 200 ms y casi toda petición GraphQL pagaba un costo fijo:

- **El schema de GraphQL se armaba en cada petición** (~15 ms, 60 % de una lista chica). ADR-046 dejó en memoria la metadata, pero `SchemaBuilder::getSchema()` vuelve a crear todos los tipos cada vez.
- **`Itinerarios::deSalidas` unía `salida_parada` consigo misma** para sacar los trayectos de cada par de paradas: PostgreSQL recorría la tabla entera. Lo usan la venta, el abordaje y el seguimiento.
- **El abordaje traía las paradas de la ruta en la misma consulta que las salidas**: miles de filas repetidas por salida, y un enclave por consulta (la herencia de `Enclave`, ADR-046).
- **El calendario hidrataba cada salida como entidad** (con ruta, bus y empresa) solo para leer seis columnas.
- **Los buses en recorrido** (`SalidasEnRecorrido`) preguntaban por boletos vigentes con un `EXISTS` dentro de la consulta de salidas, y PostgreSQL elegía recorrer los ~170 mil boletos vigentes para armar un hash (~160 ms) en vez de buscar los de unos cientos de salidas por su índice.
- **El listado de boletos contaba el total exacto**: el rango por defecto (±30 días) son cientos de miles de boletos, ~250 ms solo en el `COUNT`, en cada carga y cada cambio de página.

## Decisión

- **Schema en memoria**: `GraphQL\EsquemaEnMemoria` decora `api_platform.graphql.schema_builder` y guarda el schema durante la vida del proceso, como `MetadataEnMemoria` con la metadata.
- **Itinerarios sin autounión**: se leen las paradas de las salidas, luego los trayectos entre esos enclaves (`origen_id IN … AND destino_id IN …`) y los pares se arman en PHP. Mismo resultado (comparado sobre 3 000 salidas, 52 mil trayectos).
- **Abordaje con `ParadasDeRutas::cargar()`** en vez de unir las paradas en la consulta de salidas.
- **Calendario por columnas**: `ConsultaSalidas::calendario()` lee id, fecha, estado, ruta, bus y empresa como escalares; las rutas salen de `ParadasDeRutas` y del mapa de identidad. Respuesta idéntica byte a byte.
- **Buses en recorrido en dos pasos**: primero las salidas candidatas de la ventana y, de esas, las que tienen boletos vigentes (`IN` con sus ids). Mismas salidas que antes.
- **Ocupación del tablero sin CTE** (`ConsultaTablero::salidas`): cada agregado (boletos, paradas, asientos) se acota por la fecha de la salida con su propio `JOIN`. Con las salidas en un CTE, PostgreSQL estimaba decenas de millones de filas desde unas 3 000 salidas y compilaba la consulta con JIT (~700 ms, sin importar cuántos datos hubiera). Pesa cuando la copia del tablero (ADR-046) está vieja y se calcula en la petición, y en la tarea `refrescar_tablero` de cada minuto.
- **Tope en el total del listado de boletos**: `ListadoBoletos::TOPE_TOTAL` (1 000). Se cuentan a lo más 1 001 filas; la respuesta trae `total` (hasta el tope) y `totalExacto`. Con `totalExacto = false` el paginador dice «1–25 de más de 1000».

## Consecuencias

- Resultado (p95 en ms, misma base, antes → después): listado de boletos 316 → 43 (por día de salida 277 → 54); buses en recorrido 299 → 94; salidas del abordaje 258 → 84; calendario de una semana 189 → 87; listas GraphQL 31–78 → 7–62 (`FullList` 34 → 7, usuarios 44 → 14). Ninguno de los ~60 endpoints que usa la aplicación pasa de 200 ms. El calendario de un mes con todas las rutas (6 000 salidas, 930 KB; la pantalla no lo pide, muestra los días que caben) bajó de 509 a ~200 ms.
- Tablero sin copia (misma base): 2,4 s → 1,1 s (30 días: 3,2 → 1,7 s); la consulta de ocupación sobre 9 días, 1 000 → 290 ms. Lo que queda son las agregaciones de varias semanas de boletos, que la copia en caché sigue cubriendo.
- Si otra consulta dispara el JIT en producción (`pg_stat_statements.jit_functions > 0`), la opción general es `jit = off` en la base (`compose.yaml`), lo usual en cargas transaccionales.
- **El listado de boletos no dice cuántos hay más allá de 1 000** y el paginador llega hasta la página 40 (de 25). Para ver más atrás hay que acotar el filtro (fechas, ruta, estación). Si hace falta el número exacto, se puede pedir aparte sin frenar la lista.
- Un cambio de recursos de API Platform exige reiniciar los workers para que se vea en GraphQL; el despliegue ya lo hace (igual que con la metadata, ADR-046).
- Una lista nueva que necesite saber si sus salidas tienen boletos debe traer los ids primero y preguntar con `IN`, no con un `EXISTS` correlacionado sobre `boleto_asiento`: el plan con hash recorre todos los boletos vigentes.
- Las cifras son de una base sintética; el p95 real se mide en producción con los logs de acceso de Caddy, la tabla `actividad` y `pg_stat_statements`, como en ADR-046.
