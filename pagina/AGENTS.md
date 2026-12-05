# AGENTS.md — Página web pública

Venta de boletos en línea (ADR-021, ADR-023). Reemplaza a la aplicación Symfony aparte del legado (`docs/transportesfuentedelnorte.com`): una SPA que usa la API pública del backend y su base de datos, con las páginas públicas prerenderizadas en cada idioma para los buscadores.

## Cómo se sirve

- `npm run build`: type-check + `vite build` (cliente en `../backend/public/pagina/`) + `vite build --ssr src/entry-server.ts` (en `.ssr/`, se borra al final) + `node scripts/prerender.mjs`, que escribe `<idioma>/<ruta>/index.html` de las páginas públicas, `sitemap.xml` y `robots.txt`. `PAGINA_ORIGEN` (dominio de las canónicas, por defecto `https://transportesfuentedelnorte.com`); si `PAGINA_BACKEND` responde al compilar, la página de estaciones sale con el directorio incluido.
- El backend la sirve en `/pagina/` (`App\Controller\PaginaController`): `/pagina/` redirige al idioma del navegador; si hay HTML prerenderizado para la ruta lo entrega, si no el `index.html` de la SPA. Caddy no envía `/pagina*` al contenedor del frontend (por eso el dashboard del personal está en `/venta-en-linea`).
- Dominio público (plan de migración, fase 1): un bloque propio de `backend/frankenphp/Caddyfile` lo sirve con `PAGINA_PUBLICA_HOSTS` (compose lo pasa; sin él el bloque queda inerte). Solo deja pasar `/pagina*`, `/api/publico*` y `/.well-known/mercure*`; el resto responde 404 y las rutas de la web vieja redirigen. `PAGINA_ORIGEN` fija el dominio de los enlaces que arma el backend (correos, «Mis compras», cobros): `App\Venta\EnLinea\UrlPagina`.
- Mantenimiento (`ConfiguracionPagina::mantenimiento`, en `/venta-en-linea?pestana=configuracion`): en los hosts de `PAGINA_PUBLICA_HOSTS`, `App\Venta\EnLinea\MantenimientoPagina` lleva toda ruta `/pagina*` a `/pagina/mantenimiento` (503, plantilla `templates/pagina/mantenimiento.html.twig`) y la API pública responde 503 `mantenimiento`, salvo el pago en curso, la vuelta del banco y el resultado de la compra. En el dominio del personal la página se sigue viendo.
- Pago en dólares: el cliente elige la moneda en el resumen del pago (quetzales por defecto). Con `moneda: "USD"`, `CompraWeb` cobra el total convertido con `ConfiguracionPagina::tasaDolar` (`TasaDolar`, default Q 7); `PagoWeb` guarda lo cobrado y la tasa (`getCobrado()`), y la venta y la factura quedan en quetzales.
- La API es del mismo origen: `/api/publico/*` (sin sesión, limitada por IP) y el hub Mercure en `/.well-known/mercure`.
- `npm run dev`: Vite en `http://localhost:9100/pagina/` con proxy de `/api` y Mercure al backend (`PAGINA_BACKEND`, por defecto `https://localhost`, el stack local con el certificado de Caddy). El proxy no cambia el `Host`: la vuelta del banco (3-D Secure) queda en el mismo origen que la página, como en producción.
- `npm install` usa `legacy-peer-deps` (`.npmrc`), igual que el frontend.

## Stack

Vue 3 (`<script setup lang="ts">`), vue-router, Pinia, vue-i18n, PrimeVue 4 (tema Aura con preset de la marca, en la capa CSS `primevue`), FormKit 2, Tailwind 4 (tokens `marca-*` y `acento-*` en `main.css`), íconos de Google Material Symbols compilados con unplugin-icons (sin llamadas a Iconify en tiempo de ejecución). **Sin Stimulus ni Turbo.**

Reutiliza del frontend por alias (ver `vite.config.ts` y `tsconfig.app.json`): `@/core/croquis/*` y `@/shared/bus-map/*` (el mismo mapa del bus que ve la taquilla), `@/shared/formkit/*` (inputs FormKit sobre PrimeVue) y `@/shared/mapa/*` (el mapa base de MapLibre, ADR-055). Esos archivos usan las APIs de Vue sin importarlas: por eso `unplugin-auto-import` (`src/auto-imports.d.ts` es generado). **`resolve.dedupe` y `paths`** fuerzan que Vue, PrimeVue, FormKit y Pinia se resuelvan desde `pagina/node_modules` aunque el import venga de `frontend/src`: con dos copias de PrimeVue, el tema solo queda registrado en una y los componentes de la otra salen sin variables (selects transparentes).

## Mapa

| Archivo | Qué hace |
|---|---|
| `src/app.ts`, `src/main.ts`, `src/entry-server.ts` | Arma la app (Pinia, router, i18n, PrimeVue, FormKit); cliente (monta sin hidratar); render de servidor para el prerender |
| `src/router.ts` | Rutas con idioma (`/:idioma/…`); `ESTATICAS` = páginas prerenderizadas e indexables |
| `src/seo.ts` | Título, descripción, canónica y `hreflang` (cliente y prerender) |
| `src/i18n/` | `index.ts` (idiomas, detección, `REGION` para Intl), `mensajes/*.ts` (interfaz; `es` es la fuente y el tipo de las demás), `contenido/*.ts` (historia, servicios, términos; `CONTACTO`) |
| `src/api.ts`, `src/tipos.ts` | Cliente y contratos de `/api/publico` |
| `src/viaje.ts` | Store de la compra: búsqueda, salidas por sentido, acordeón abierto, asientos elegidos (locales hasta pagar), `sessionStorage` |
| `src/carrito.ts` | Store del carrito del backend (token en `sessionStorage`: sobrevive a la vuelta del banco) |
| `src/modelo.ts` | Reglas puras (tarjeta, estado del mapa, elección, departamentos, fechas, importes) — con tests |
| `src/errores.ts` | Código del backend → mensaje traducido (+ motivo del banco) |
| `src/paginas/` | `InicioPagina` (toda la compra), `PagoPagina`, `CompraPagina`; `CobroPagina` (enlace de cobro, ADR-077: pago suelto con tarjeta a una empresa, `/:idioma/cobro/:token`); informativas: `Servicios`, `Estaciones`, `Nosotros`, `Politicas`, `Contacto` |
| `src/mapaRutas.ts`, `src/etiquetasMapa.ts`, `src/cicloRutas.ts`, `src/trazo.ts`, `src/componentes/compra/MapaRutas.vue`, `MapaRutasLienzo.vue` | Mapa de rutas sobre el buscador (`GET /api/publico/rutas`, caché 5 min): sin búsqueda, las rutas con salidas que aún no salen hoy (`hoy`; la ida y la vuelta una vez) y, con origen, un camino por destino final de las que salen de ahí (las de hoy; si hoy no hay, todas) pasan una por una y sin fin (`ciclo` de la vista, `cicloRutas.ts`): aparece el origen con su nombre, una línea continua se dibuja hasta el destino en 0.3 a 1 segundo según su largo (`trazo.ts`) develando las paradas (sus nombres nacen ocultos: `EtiquetasMapa` con `ocultas`); medio segundo después de llegar se desvanece y, ya desvanecida, aparece el origen de la siguiente (si es el mismo, no se mueve: no se desvanece y su nombre es el mismo chip). Va en un SVG encima del mapa con GSAP (MapLibre no repinta nada mientras tanto), se detiene fuera de la pantalla (con «reducir movimiento» es igual: dibujar la ruta es lo que se quiere mostrar) y se corta al elegir el destino. Si ya no queda ninguna, la red como una línea discontinua sin atajos (da idea del área). Con origen y destino, la trayectoria del viaje una sola vez (`trayectoria`: la que más coincide con todas las rutas que lo hacen) con el nombre de sus paradas, o un aviso si ninguna los une. Las paradas mal ubicadas u ordenadas en los datos que hacen ir y volver la línea no se dibujan (`sinPicos`). Etiquetas en el DOM que no se pisan ni tapan los botones del mapa ni lo marcado con `data-obstaculo` (`EtiquetasMapa`: derecha, izquierda, arriba o abajo; si no caben, se esconden hasta acercar). Al pasar el puntero por un punto, su nombre en un globo. `MapaRutas` reserva el alto y pide el chunk de MapLibre (`MapaRutasLienzo`, ~310 KB gzip + worker) solo cuando el mapa se acerca a la pantalla y el navegador está libre; con ahorro de datos, al pulsar un botón. Reutiliza `@/shared/mapa/*` del frontend; las teselas salen de `/mapas/` (ADR-055; Caddy las sirve también en el dominio público, `npm run dev` las pasa por proxy). No se prerenderiza. |
| `src/componentes/compra/`, `src/recorrido.ts` | `BuscadorViaje`, `ListaSalidas` (la fecha del sentido con la leyenda de sus asientos; sus salidas, en acordeón dentro de un modal), `TarjetaSalida` (container queries sobre la tarjeta: el precio, los libres y el botón al lado del recorrido en una ancha y debajo en una angosta), `RecorridoSalida` (el recorrido del bus como una línea con un bus en cada punta y un punto por parada (las de en medio, solo si su nombre cabe), la hora arriba —«≈» la estimada, «+1» otro día; ADR-030—, el nombre abajo donde quepan y, sobre cada parada de en medio con nombre a la vista, un bus tenue entre la hora y la línea: `disponer` en `recorrido.ts` acomoda primero dónde sube y baja el cliente y las puntas del bus, que se acortan o cortan con «…» antes de esconderse; si el cliente hace un tramo, lo de fuera tenue), `CroquisSalida` (mapa en vivo), `BarraCompra` (total + "Pagar asientos") |
| `src/componentes/` | Encabezado (menú en cajón en móvil), pie, selector de idioma, resumen del carrito, `CroquisElegidos` (miniatura del bus con una línea de cada asiento elegido a su número), desafío del banco, íconos |
| `src/llave.ts`, `src/modificacion.ts` | «Mis compras» (ADR-059): la llave del cliente en `localStorage` y las reglas puras del pedido de modificación (con tests) |
| `src/paginas/MisComprasPagina.vue`, `ModificarViajePagina.vue`, `src/componentes/modificar/` | Viajes comprados (próximos y pasados con su factura) y la modificación de un viaje: elegir otra salida/asiento (`SelectorAsientoViaje`), cotizar, pagar la diferencia con 3-D Secure |
| `src/tresDs.ts` | Pasos del navegador en 3-D Secure (formularios a iframes, datos del navegador, huella) |
| `scripts/prerender.mjs` | HTML por idioma, `sitemap.xml`, `robots.txt` |

## Flujo (ADR-023)

1. Inicio: origen y destino (agrupados por departamento) e ida y vuelta y, debajo en el mismo formulario, la fecha de ida (etiqueta «Fecha que viaja») y, con ida y vuelta, la de regreso («Fecha de regreso», desde el día de la ida), del ancho de origen y destino (`ListaSalidas` va en la cuadrícula de `BuscadorViaje`); empiezan vacías. La fecha se deshabilita sin origen y destino. Al elegirla, el campo dice «Buscando salidas…» y, ya cargadas, se abren en un modal (a pantalla completa en el teléfono): «Cancelar» (o cerrarlo) deja la fecha y los asientos como estaban; «Continuar la compra» se queda con lo elegido, y bajo la fecha queda una leyenda con los asientos por hora de salida (`asientosPorHora`). La búsqueda queda en la URL (`?o=&d=&f=&r=`).
2. Cada salida (su recorrido con las horas, precios A/B, libres y ocupados) se abre como acordeón con todas sus paradas y el croquis en vivo (Mercure). Tocar un asiento lo elige **en el navegador**; si otro lo ocupa, se quita y se avisa. La barra de abajo suma el total.
3. "Pagar asientos": `POST /api/publico/carritos` aparta ida y regreso juntos o nada; si otro tomó alguno (409), se quitan de la elección y se avisa sin pasar al pago.
4. Pago: resumen con tiempo restante, la ruta con la duración del viaje y el croquis en miniatura con los asientos señalados por líneas guía (`CroquisElegidos`), datos del comprador, tarjeta, dirección de facturación (país → región → ciudad de listas, texto libre donde no hay datos) y factura (NIT, buscado en la SAT, y «A nombre de»; ADR-041). 3-D Secure como antes (`tresDs.ts`, `DesafioBanco.vue`); tras cada paso se reenvía el pago con `continuar`. "Volver a los asientos" o salir sin pagar suelta los asientos.
5. Compra: se descarga el PDF (ida y regreso en el mismo archivo) una vez y queda el botón; el boleto también llega por correo.

6. «Mis compras» (ADR-059): al pagar queda en el navegador la llave del cliente (también llega en el correo del boleto, o se pide con el correo). Los viajes próximos se modifican (hora, ruta, asiento, clase, agregar asientos; sin anular ni cancelar): se cotiza y, si cuesta más o hay penalización, se paga con tarjeta; si cuesta menos no hay reembolso. Los pasados descargan su factura.

Con el Org ID de `ConfiguracionCybersource` (`app:pago:configuracion --org-id`), la página carga el script de huella del dispositivo del banco (`/api/publico/carritos/{token}/huella`).

Con la pasarela simulada: `4000 0000 0000 0002` rechaza, `4000 0000 0000 3220` pide 3-D Secure, otra Visa/Mastercard válida aprueba.

## Idiomas

`es` (fuente), `en`, `fr`, `de`, `it`. Para agregar un texto: la clave en `mensajes/es.ts` y en las demás (el test `idiomas.spec.ts` exige las mismas claves). En vue-i18n `{`, `}`, `@` y `|` son sintaxis: no usarlos literales en los mensajes. Fechas e importes con `Intl` según `REGION[idioma]`; la zona horaria siempre `America/Guatemala`.

## Convenciones

Las del frontend (`../frontend/AGENTS.md`): mobile-first, lógica en funciones puras con tests, textos en español de Guatemala (usted). No guardar ni registrar datos de tarjeta en el navegador. Lo que use `window`/`document`/`sessionStorage` debe tolerar el render de servidor (prerender): en `onMounted` o protegido.
