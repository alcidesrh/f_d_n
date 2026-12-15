# web: el frontend nuevo

Reescritura del frontend de Fuentes del Norte con las mismas reglas de negocio y el mismo backend (Symfony + API Platform). Convive con `frontend/` hasta que lo reemplace.

- Svelte 5 (runes) y SvelteKit 3 como SPA estática (`adapter-static`, `index.html` de respaldo).
- Tailwind 4 con los tokens del diseño «la terminal» en `src/app.css`.
- bits-ui para diálogos, combobox y popovers; Material Symbols para los íconos.
- Las reglas puras del dominio están en `src/lib/dominio` (copiadas de `frontend/src/core`, con sus pruebas).

## Arrancar

```sh
cd web
npm install
FDN_BACKEND=https://localhost npm run dev   # http://localhost:9200, /api y Mercure van al backend
```

## Revisar

```sh
npm run check   # svelte-check
npm test        # vitest
npm run build   # build/
```

## Archivos que sirve el despliegue

El mapa de seguimiento pide `/mapas/mapa.json` y sus teselas, que ya sirve el despliegue actual (`make mapas`); en desarrollo, Vite los reenvía al backend.

Los videos del tablero se piden en `/videos/<archivo>.mp4` y no se copian a
`web/static` (son unos 50 MB). Hoy están en `frontend/public/videos/`; al
desplegar este frontend, esa carpeta tiene que seguir servida en `/videos/`.
