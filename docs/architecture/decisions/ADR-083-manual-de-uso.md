# ADR-083: Manual de uso con temas, tutoriales y videos

**Estado:** Aceptada (2026-12-11).

## Contexto

Los videos que explican el sistema se subían al repositorio (`frontend/public/videos/`) y se enlazaban a mano en el tablero (`VideosTutoriales`): cada video nuevo pedía un commit y un despliegue, no había orden por temas y no se podía acompañar un video con texto, imágenes o documentos. Las guías de `/ayuda` son texto escrito en el código (`features/ayuda/contenido/`): sirven para «cómo se hace esto aquí», no para un curso con medios que arme quien capacita al personal.

## Decisión

- **Un árbol de entradas** (`ManualEntrada`): cada una es un **tema** (agrupa subtemas y tutoriales; solo título, ícono y resumen) o un **tutorial** (la hoja, con su contenido). Se arma con `padre` y `posicion`; hasta 8 niveles; un tutorial no tiene nada dentro. Borrar una entrada borra lo que cuelga de ella (`ON DELETE CASCADE`).
- **El contenido de un tutorial es una lista de bloques** (`bloques`, JSON), que el frontend pinta con una plantilla fija (`features/manual/ManualBloques.vue`): `titulo`, `texto`, `aviso` (consejo, para saber, atención), `imagen`, `video` y `documento`. El texto admite párrafos, viñetas («- »), pasos («1. »), `**negrita**` y enlaces `[texto](manual:12)` o `[texto](https://…)`, y se pinta pieza a pieza como texto: **no se guarda ni se pinta HTML** (sin riesgo de inyectar código desde el editor). El backend valida cada bloque (`App\Manual\Bloques`).
- **Biblioteca de archivos** (`ManualRecurso`): imágenes (JPG, PNG, GIF, WebP; 20 MB), videos (MP4, MOV, WebM; 500 MB) y documentos (PDF, Word, Excel, PowerPoint, texto; 50 MB). El tipo se reconoce por el contenido (`App\Manual\TipoArchivo`, que reutiliza `App\Chat\Archivos::reconocer`). El contenido vive en disco (`MANUAL_ARCHIVOS_DIR`, por defecto `/data/manual` en el volumen persistente). Un archivo se usa desde varios tutoriales y no se borra mientras alguno lo use.
- **Subida por partes**: PHP recibe hasta 10 MB por archivo (`upload_max_filesize`, lo del chat), así que el navegador manda trozos de 8 MB con su posición (`POST /api/manual/recursos?subida=&desde=&total=&nombre=`); el servidor los junta en `subidas/` y registra el archivo con el último. Una parte fuera de lugar responde 409 con lo recibido y el navegador sigue desde ahí. No se tocan los límites de PHP.
- **Se sirven por URL firmada que vence** (como los del chat): `<img>` y `<video>` no llevan el Bearer. Los videos se sirven por rangos (`Range` → 206) para adelantar sin bajarlos enteros.
- **Borrador** (`visible` falso): una entrada nueva nace en borrador; solo la ve quien edita, y ocultarla oculta todo lo que cuelga de ella. Se publica con un botón aparte del guardado (`PUT /api/manual/entradas/{id}/publicacion`): publicar un tutorial publica también los temas que lo contienen (si no, no se vería) y publicar un tema publica todo lo que tiene dentro (`App\Manual\Arbol::aPublicar`); pasar a borrador solo toca esa entrada. En la lectura, quien edita ve también los borradores, marcados y con un aviso de cuántos hay; los demás, solo lo publicado.
- **Accesos**: leer, cualquiera con sesión. Editar (índice, contenido y biblioteca) pide la capacidad nueva `manual.editar`, sin dimensiones.
- **Pantallas**: `/manual/:id?` (índice plegable con búsqueda, portada con los temas, un tema con lo que tiene dentro, un tutorial con su contenido y el anterior y siguiente en orden de lectura) y `/manual/editar/:id?` (el índice con `OutlineTree`, que suma `removable` e `isLeaf` para no quitar arrastrando ni meter nada bajo un tutorial; la entrada con su contenido, vista previa, biblioteca y aviso de cambios sin guardar). El tablero y `/ayuda` enlazan al manual.
- API en `Controller/ManualController` (`/api/manual`): índice, entrada, crear, guardar, eliminar, ordenar (el árbol entero, `App\Manual\Arbol::colocar`), biblioteca, subir, eliminar archivo y el archivo firmado.

## Consecuencias

- El manual se arma desde la aplicación, sin commits ni despliegues. Los videos de `frontend/public/videos/` siguen en el tablero hasta que se suban al manual.
- La plantilla es fija: no se elige el diseño de cada tutorial. A cambio se ven todos iguales y nadie puede romper la página.
- Las guías de `/ayuda` siguen en el código; el manual no las reemplaza.
- No hay audiencias por rol (como las cajas de la administración): todo lo publicado lo ve cualquiera con sesión.
- Los archivos no se transcodifican: un video grabado en un formato que el navegador no reproduce se rechaza al subirlo (MKV) o puede no verse en todos (MOV con códecs raros).
