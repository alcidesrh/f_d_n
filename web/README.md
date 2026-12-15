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
