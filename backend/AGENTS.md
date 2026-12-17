# AGENTS.md

## Documentation

No hay sitio MkDocs (eliminado 2026-09 por documentar el modelo de datos viejo). Fuentes vigentes:

| Área | Ruta |
|------|------|
| Terminología de dominio + estado del modelo | `../AGENTS.md` (raíz) |
| Contexto de dominio | `../CONTEXT.md` |
| ADRs de arquitectura | `../docs/architecture/decisions/` |

---

## Project Overview

This project is a Symfony application exposing a GraphQL API backed by PostgreSQL and running in Docker Compose.

Main stack:

- PHP 8.4+
- Symfony 8+
- GraphQL
- Doctrine ORM
- PostgreSQL
- Docker Compose

---

## Mapa del código (`src/`)

| Carpeta | Qué hay |
|---|---|
| `Entity/` | Entidades del modelo nuevo. Todas extienden `Base\Base` (id + `label` derivado de solo lectura); `Base/` tiene las variantes (`PersonaBase`, …) y traits (timestamps, legacy). |
| `Attribute/` | Cómo se publica cada entidad: `#[ApiResourcePaginationPage]` (colección paginada por página + orden) o `#[ApiResourceNoPagination]` (catálogos). Ambas dan item, colección, create, update y delete en GraphQL; `graphQlOperations:` añade operaciones propias. |
| `ApiResource/` | Recursos que no son entidades: `Agnostic` (`collectionAgnostic`: options `{ value, label }` de cualquier entidad, borrado múltiple; la búsqueda por palabras en `BuscadorOpciones`), configuración por `entityClass`. |
| `Resolver/` | Resolvers GraphQL propios (listas agnósticas, borrado múltiple, guardado de configuración de entidades). |
| `Acceso/` | Accesos con alcance (ADR-039). Catálogo en el código: `Capacidad` (las del dominio, cada una con su `Dimension` —empresa, estación o ninguna— y los `Limite` que admite) y `#[Recurso]` en cada entidad (CRUD genérico `{entidad}.ver\|editar\|eliminar`, campo de empresa, solo lectura, oculto, borrable) → `Catalogo\Catalogo`. Puro: `Ambito` (empresas × estaciones, null = todas), `Alcance` (unión de ámbitos; `cubre()`, `condicion()` para DQL), `Ubicacion` (dónde cae una operación), `PermisosUsuario` (capacidad → alcance y límites desde las `Concesion`), `Delegacion` (quién puede otorgar qué a quién, sin escalar). Con BD: `Autorizacion` (asignaciones vigentes del usuario, una vez por petición), `CapacidadVoter` (`isGranted('cap', null\|Ubicacion\|entidad)`), `Ubicador` (empresa del registro + estación de trabajo, o la agencia), `FiltroAlcance` (acota un QueryBuilder), `EstacionTrabajo`, `UsuarioActivo` (user checker). `Api/`: `SeguridadPorDefecto` (decora la metadata de API Platform: `security` de cada operación de `App\Entity` según su `#[Recurso]`) y `AlcanceEnColecciones` (filtra colecciones por empresa); `MetadataEnMemoria` guarda la metadata de cada clase durante el proceso (la fábrica de Doctrine de API Platform queda fuera de su caché, ADR-046). `Administracion/`: `AdministracionAccesos` (roles, asignaciones, activar, quién puede, sin alcance; cada cambio en la bitácora `usuario`/`rol` y avisado por Mercure) y `BitacoraAcceso`. `Legado/EquivalenciasLegado`: rol del legado → capacidades y si se acota por estación. Endpoints en `Controller/AccesoController` (`/api/acceso`) y `MiAccesoController` (`/api/me/acceso`, `/api/me/estacion-trabajo`). `Suplantacion/` (ADR-054): el administrador del sistema entra como otro usuario con un token aparte marcado (`ApiToken.suplantadoPor`); reglas puras en `ReglasSuplantacion` (quién a quién, qué rutas se cortan), `Suplantador` (iniciar, terminar, estado para `/api/me/acceso`), `SuplantacionActual` (lo fija `ApiTokenHandler`), `BloqueoDuranteSuplantacion`, configuración `ConfiguracionSuplantacion` (`AjustesSuplantacion`, `GestionSuplantacion`); endpoints en `Controller/SuplantacionController`. |
| `Security/` | Autenticación por Bearer (`ApiTokenHandler`; el firewall es `stateless`: sin sesión ni cookie, ADR-046), GraphiQL solo en desarrollo y hasher legacy. Al crear o editar un usuario por la API, `Usuario/UsuarioPasswordHasher` hashea la contraseña. La autorización está en `Acceso/`. |
| `EventListener/` | `TenantFilterListener` (piso de visibilidad por las empresas de las asignaciones del usuario, ADR-015/039), `LogoutListener` (revoca el Bearer en `POST /api/logout`) y `RechazoComoJson` (responde cualquier `App\Excepcion\Rechazo` sin atrapar como `{ error, codigo, ...detalle }` con su estado). |
| `Controller/` | Endpoints REST fuera de API Platform: login, cambio de contraseña, accesos, sincronización de rutas. Cada uno exige su capacidad con `isGranted()` y, si opera sobre algo con empresa o estación, sobre su `Ubicacion` (el voter no deja pasar a nadie por rol). |
| `Taxonomy/` | Taxonomía agnóstica (ADR-018): árbol puro (`TaxonomyTree`), lectura por lotes (`TaxonomyTreeReader`), reemplazo del árbol (`TaxonomyTreeWriter`) y resolución de `subjectClass` (`SubjectRegistry`). |
| `Navigation/` | Navegación por capacidad (ADR-049): qué pantallas puede abrir un usuario (`Pantallas` sobre las `VueRoute` sincronizadas por `VueRouteSynchronizer`; `Pantalla`, la regla pura de `meta.capacidad`/`meta.recurso`; `PatronRuta`, paths de vue-router), audiencia opcional por roles (`Audiencia`: sin roles, a todos), menús del usuario ya podados (`UserMenus`), árbol del editor (`MenuTree`) y áreas (`MenuLayout`). Endpoints en `Controller/MenuController`. |
| `Croquis/` | Croquis del bus (ADR-019): reglas puras (`Croquis`: validación, coordenadas del legado, firma), lectura/reemplazo por bus (`CroquisBus`; no cambia la distribución de un bus con salidas activas), plantillas de la flota (`PlantillasCroquis`) y moldes (`Moldes`: asocia cada bus con su `Croquis`, ADR-027). Endpoints en `Controller/BusCroquisController`. |
| `Venta/` | Venta de asientos (ADR-021). Puro: `Itinerario`/`Tramo` (paradas de una salida desde su horario, sus pares con trayecto y la hora en cada parada; ADR-030), `Ocupacion`, `EspecificidadTarifa`. Con BD: `Itinerarios`, `BuscadorSalidas` (salidas que pasan por una parada y luego por otra, por la hora en la parada de subida; vendidos por tramo), `Disponibilidad`, `ResolutorTarifa`, `ReglasVenta`, `RegistroVenta` (taquilla/agencia), `Reservas` + `CompraWeb` (página), `Agencia/SaldoAgencia`, `Boleto/` (comprobante, PDF, `CodigoQr`, `LlaveBoleto`, `ConsultaBoletos`; `Listado/`: listado de boletos con filtros, ADR-033; `Flujo/`: el workflow del boleto, ADR-037 — `FlujoBoleto` es el único camino para cambiar su estado, guards en `ReglasTransicion`), `Anulacion/` (`AnulacionBoletos`: anula boletos y su factura, devuelve saldo a agencias) y `Reasignacion/` (`ReasignacionBoletos`, `SolicitudReasignacion`), `ReglasBoletos` (reglas puras de ambas: antes de la hora de salida, factura completa, misma empresa y mismo precio), `Acceso/AccesoVentas` (quién ve y quién opera una venta), `Facturacion/` (puertos `CertificadorFel` y `ConsultaContribuyente`; adaptador real `Forcon/`, elegido por `ConfiguracionForcon` en `FelActivo`, ADR-047; credenciales por empresa en `CredencialesFel`) y `Pago/` (puerto `PasarelaPago` de varios pasos; adaptador real `Cybersource/`, elegido por `ConfiguracionCybersource` en `PasarelaActiva`; comercio por empresa en `CredencialPago`; `Transacciones/`: búsqueda, detalle y devoluciones en la pasarela, ADR-075 — puerto `Transacciones` con `TransaccionesActivas`, `ConsultaTransacciones`, `Reembolsos` y las reglas puras `ReglasReembolso` y `DevolucionIncierta` (devoluciones sin respuesta); entidad `ReembolsoPago`; `Enlace/`: cobros por enlace, ADR-077 — puro `Vigencia`, `SolicitudCobro`, `TitularFactura`; `CobroPorEnlace` (el pago público con 3-D Secure y su factura) y `EnlacesCobro` (generar, listar, anular, reintentar la factura); entidades `EnlaceCobro` y `PagoEnlace`). Endpoints en `Controller/VentaController`, `BoletoController` (`/api/boletos`), `AgenciaController`, `PublicoController`, `PaginaController`, `PagosController` (`/api/pagos`), `EnlacesCobroController` (`/api/pagos/enlaces`), `CobroPublicoController` (`/api/publico/cobros`); la configuración de Forcon y Cybersource, en `ConfiguracionProveedoresController` (`GestionForcon`, `GestionCybersource`). |
| `Ruta/` | Ruta con paradas ordenadas (ADR-030). Puro: `Horario` (hora en cada parada a partir de la salida y los minutos). Con BD (DBAL, sirve a la app y a la migración): `Horarios::fijar()` escribe `salida_parada`; una salida con boletos conserva sus paradas y solo se recalculan las horas. Catálogo de trayectos: `Trayectos` (el de cada par de paradas de una ruta; uno suelto con `par()`). `ParadasDeRutas::cargar()`: paradas, enclaves y tiempos de muchas rutas en una consulta; úsalo en toda lista que recorra `getOrigen()`/`getDestino()`/duración (sin él, cada enclave es una consulta: `Enclave` tiene subclase y Doctrine no lo deja perezoso, ADR-046). Edición: `Paradas` (puro: valida, avisos de minutos que retroceden, ruta de regreso) y `EdicionRutas` (listar, leer, guardar —asegura el trayecto de cada par y rehace el horario de las salidas futuras—, duplicar/invertir, eliminar sin uso); endpoints en `Controller/RutaController` (`/api/gestion-rutas`). Entidades `Ruta` (GraphQL, origen/destino derivados), `Parada`, `ParadaTiempo` y `SalidaParada` (sin GraphQL). |
| `Bitacora/` | Bitácora de `Salida`, `BoletoAsiento` y `Encomienda` (ADR-028): `RegistradorBitacora` (listener de Doctrine; escribe con DBAL en la misma transacción; `anotar()` suma datos como el motivo de una anulación; de las transiciones de los workflows, ADR-037/038, anota `transicion` y el contexto `CONTEXTO`), `TipoRegistro` y `Operacion` (los enums `OperacionBoleto`/`OperacionSalida` están en `Entity/Enum`), `ConsultaBitacora`. `RegistradorCambios` (ADR-051: cambios campo a campo de las demás entidades, `entidad = 'cambio'`, si `cambiosEntidades`). Cada fila lleva el `request_id` de la petición. Entidad `Bitacora` (sin GraphQL). Endpoint en `Controller/BitacoraController`. |
| `Actividad/` | Bitácora diaria de los usuarios (ADR-051). Puro: `Politica` (foto de la configuración: qué familia se registra, a quién se sigue), `Seleccion`, `Sujeto`, `NivelActividad`, `TipoActividad`, `Detalle` (lista blanca, sin secretos, acotado), `RutaNormalizada`, `OperacionGraphql`. Captura: `RegistroActividad` (búfer y un `INSERT` por petición; sondeos agregados, en worker cada 60 s; `request_id`), `CapturaPeticion` (`kernel.request/response/terminate`, `X-Request-Id`, `X-Actividad: sondeo`), `CapturaSesion` (inicio, cierre, fallo). Tabla `actividad` solo por DBAL, particionada por mes (`Particiones`: asegurar, exportar a CSV.gz y borrar). `ResumenDiario` (`actividad_resumen_diario`), `ConsultaBitacoraDiaria` (día y línea de tiempo con la bitácora de negocio). Configuración `ConfiguracionBitacora` leída por `AjustesBitacora` (DBAL, 30 s) y editada por `GestionBitacora`. Tarea `Tarea/MantenerBitacora` (`bitacora_diaria`). Endpoints en `Controller/ActividadController` (`/api/actividad`, la SPA) y `BitacoraDiariaController` (`/api/bitacora-diaria`; `bitacora.usuarios` y `bitacora.configurar`). |
| `Salida/` | Gestión de salidas (ADR-024). Puro: `Programacion/` (`Programacion`, `Momento`: valida y despliega la programación), `AgendaBus` (choques de un bus), `FirmaSalida` (idénticas), `FiltroSalidas`. Con BD: `ProgramadorSalidas` (vista previa y creación), `Esquemas` (esquemas guardados), `Horizonte/` (esquemas automáticos, ADR-044: `Cadencia` puro, `HorizonteSalidas` despliega por tramos con frontera, conflictos y pausa avisados por el chat), `GestionSalidas` (editar/anular/eliminar con propagación; omite las que tienen asientos: `AsientosVendidos`), `ConsultaSalidas` (listado), `AgendaFlota`, `DetalleSalida` ("Ver": croquis, ocupación y resumen de venta) y `Manifiesto/` (puro: `Manifiesto`, `Pasajero`; con BD: `ManifiestoSalida`; PDF con dompdf: `ManifiestoPdf`, plantillas en `templates/salida/`). Endpoints en `Controller/SalidaController` (`/api/gestion-salidas`). |
| `Seguimiento/` | Buses en recorrido en el mapa (ADR-025): `SalidasEnRecorrido` (salidas que ya salieron y sus paradas; `paradas()` sirve a cualquier lista de salidas), `TrazadoDeRuta`/`Gazetario` (coordenadas de las estaciones), `PlanDeViaje` (posición simulada), GPS por Traccar (`LecturaOsmAnd`, última lectura en `GpsReciente`). Historial y reproducción (ADR-050): `HistorialGps` (DBAL sobre `lectura_gps`: guardar sin repetir, raleo del bus quieto, leer, contar por ventanas, purgar), `VentanaTrayectoria` (puro: qué lecturas del bus son de una salida), `Trayectorias` (salidas del día con GPS y la trayectoria de una), tarea `Tarea/PurgarLecturasGps`. Temporal: `TelefonosDePrueba` (env `SEGUIMIENTO_GPS_PRUEBAS`, entidad `LecturaGpsPrueba`; trayectorias cortadas por más de 5 min sin lecturas o detenido). Entidad `LecturaGps` (sin GraphQL). Endpoints en `Controller/SeguimientoController` (`/api/seguimiento`). |
| `Programador/` | Programador de tareas (ADR-044). `Tarea` (catálogo cerrado: frecuencia, hora, tolerancia, mensaje), `Programa` (`#[AsSchedule('fdn')]`, reenvía a la cola `tareas`), `TareasMiddleware` (cerrojo por tarea, latido, sin reintentos), `RegistroTareas` (`estado_tarea` por DBAL; `salud()` para el tablero), `EstadoDeTarea` (puro: `detenida()`), `EjecucionManual` (+ `EjecucionManualStamp`), `TareasCommand` (`app:programador:tareas`). Ajustes por tarea (ADR-081): `AjusteTarea` (puro, valida), `AjustesTareas` (`configuracion_tarea` por DBAL), `PlanTarea` (lo efectivo: activa, frecuencia, hora, tolerancia, parámetros que declara `Tarea::parametros()`), `RecargarPrograma` (rehace el horario si cambian); historial en `corrida_tarea`; `ColasMensajes` (colas y fallidos). Los handlers de cada tarea viven en su módulo. Endpoints en `Controller/ProgramadorController` (`/api/programador`, `config.editar`). |
| `Consola/` | Administración del sistema (ADR-081): `CatalogoComandos` (catálogo cerrado por `Tema`, `ComandoAdministrable` con `Riesgo` y `ParametroComando`, `ComandoHost` solo para mostrar), `OperacionesConsola` (`operacion_consola`), `EjecutarComando` → `EjecutarComandoHandler` (cola `pesadas`, `Application` en el proceso, `SalidaOperacion`), `InformacionSistema`. `ConsolaController` (`/api/consola`; correr pide `sistema.comandos`) y `SistemaController` (`/api/sistema`). |
| `Vigilancia/` | Umbrales diarios y vigilancia de la operación (ADR-044). `ConteoDiario` (anulados, reasignados y cortesías del usuario hoy), `UmbralesDiarios` (emite `UmbralDiarioAlcanzado` tras el commit; `cruza()` puro), `VigilanciaOperativa` (alertas nuevas del tablero a los suscritos, una vez por ámbito y día en `aviso_operativo`). |
| `Afectacion/` | Afectaciones de la logística y su centinela (ADR-070). Puro: `ReglasCentinela` (qué toca con cada afectación abierta: aviso inicial, nada, escalamiento; `proximoAviso`), `ReglasAfectacion` (dónde cae para cada capacidad según sus dimensiones, quién la ve, textos de los avisos). Con BD: `Afectaciones` (reportar con el `owner` del tipo, `detectar` para los detectores —una abierta por `clave`—, editar y resolver con el `target`), `ConsultaAfectaciones` (listado por grupos de tipos con las mismas capacidades, fila, lo que puede reportar), `Destinatarios` (quién tiene alguna capacidad donde cae, desde `Autorizacion::deTodos`) y `Centinela` (avisa por el canal del sistema del chat con la tarjeta `Afectacion`, `Chat/Tarjeta/TarjetaAfectacion`). `Validacion/CapacidadDelCatalogo` (los códigos del tipo existen). Tarea `Tarea/VigilarAfectaciones` (`vigilar_afectaciones`, cada minuto). Entidades `TipoAfectacion` (CRUD genérico) y `Afectacion` (sin GraphQL). Endpoints en `Controller/AfectacionController` (`/api/afectaciones`). |
| `Inventario/` | Inventario de la logística, fase 1 (ADR-071). Puro: `Cantidad` (centésimas y diezmilésimas, promedio ponderado, valor), `ReglasInventario` (estado, cuánto reponer, ubicación de un almacén por capacidad, textos del faltante). Con BD: `Inventario` (entrada, salida, envío, recepción, ajuste y niveles, con la existencia bloqueada y el movimiento en la misma transacción), `ConsultaInventario` (almacenes que ve, existencias, libro, en camino, por reponer) y `AlertasExistencia` (crea y resuelve la afectación del faltante tras el commit). Entidades `Articulo` y `Almacen` (CRUD genérico), `Existencia` y `Movimiento` (sin GraphQL). Endpoints en `Controller/InventarioController` (`/api/inventario`). |
| `Reporte/Diario/` | Reportes programados (ADR-044). `ReporteProgramado` (catálogo), `Suscripciones` (`suscripcion_reporte`), `Celdas` (puro: el alcance partido en empresa/estación), `ResumenDiario` (puro), `GeneradorReportes`, `ConsultaIncidencias`, `EntregaReportes` (chat y/o correo, una vez por día en `envio_reporte`). Endpoints en `Controller/MisReportesController` (`/api/me/reportes`). |
| `Tablero/` | Tablero de gestión de la portada. `Periodo` (puro: ventana actual y la anterior cortada a la misma hora; hoy contra el mismo día de la semana pasada), `Tablero` (puro: indicadores, rutas con señal saturada/baja, demanda, venta anticipada, alertas, también las del programador de tareas), `SalidaTablero` y `ConsultaTablero` (DBAL, ya agregado; alcance de empresa explícito). `TableroEnCache`: el endpoint lee una copia por periodo y empresa (`cache.tablero`, en PostgreSQL) que la tarea `refrescar_tablero` rehace cada minuto mientras alguien la mira; más de 2 minutos o de otro día, se calcula en la petición (ADR-046). Endpoint `Controller/TableroController` (`GET /api/tablero`, permiso `reporte.ventas`). Aparte, la distribución de la venta (ADR-069): `FiltroDistribucion` (día o rango hasta 366 días, empresas), `ConsultaTablero::distribucion()` (una consulta con el alcance) y `DistribucionVentas` (puro: por canal, punto de venta, usuario y tipo de boleto, cada boleto en un solo tipo), en `GET /api/tablero/distribucion`, sin copia. |
| `Chat/` | Chat interno (ADR-026). Puro: `Perfil` (ámbito: administración/estación/agencia) y `Directorio` (quién conversa con quién). Con BD: `Conversaciones` (bandeja, directos, grupos, mensajes con archivos y respuesta, leído/"visto", compartir, `avisarSistema`), `Archivos` (subida, tipo por contenido, URL firmada, purga), `AvisosDelSistema` (eventos de otros módulos → avisos: `SaldoAcreditado`, `SalidasAnuladas`), `AvisosChat` (Mercure privado por usuario y token de suscriptor) y `Tarjeta/` (`Tarjetas` resuelve las referencias `{tipo, id}` con los permisos del lector; `TarjetaBoleto`, `TarjetaSalida`, `TarjetaGenerica`). Entidades `ChatCanal`, `ChatMiembro`, `ChatMensaje`, `ChatArchivo` (sin GraphQL). Endpoints en `Controller/ChatController` (`/api/chat`). |
| `Correo/` | Correo de la empresa (ADR-048). Puro: `Direcciones`, `Dominios`, `Filtro`, `Redaccion` (responder, reenviar, cita). Con BD: `Cuentas`, `Buzon` (listado, detalle, acciones, contactos), `Borradores` (crear, guardar, enviar), `Adjuntos` (URL firmada, purga), `Configuracion/` (`AjustesCorreo`, `GestionCorreo`: `ConfiguracionCorreo` en la base), `Envio/` (`EnviarCorreo` asíncrono; `TransporteCorreo` decora `mailer.transports`: MailPace con el token del dominio del remitente, o `MAILER_DSN`) y `Entrante/` (`Mailpace`, que lee y verifica la firma del webhook, y `Recepcion`). Entidades `CorreoCuenta`, `CorreoMensaje`, `CorreoAdjunto`, `ConfiguracionCorreo` (sin GraphQL). Endpoints en `Controller/CorreoController` (`/api/correo`). |
| `Administracion/` | Cajas de la pantalla `/administracion` (entidades `SeccionAdministracion` y `EnlaceAdministracion`, sin GraphQL). Puro: `Destino` (ruta del frontend con parámetros o path `/…`/http(s)), `Datos` (validación, colores, orden completo, audiencia). Con BD: `PanelAdministracion` (lo que ve cada usuario —audiencia de `Navigation\Audiencia` y solo los enlaces y "Agregar nuevo" que puede abrir, `Navigation\Pantallas`— y la configuración: crear, editar, ocultar, ordenar, mover, eliminar; cada escritura responde la configuración completa). Endpoints en `Controller/AdministracionController` (`/api/administracion`; configurar pide `config.editar`). |
| `Manual/` | Manual de uso (ADR-083; entidades `ManualEntrada` —árbol de temas y tutoriales, contenido en `bloques`— y `ManualRecurso`, sin GraphQL). Puro: `Bloques` (valida el contenido de un tutorial; sin HTML), `Arbol` (ocultas para quien no edita, orden nuevo con `colocar`), `Campos`, `TipoArchivo` (video, imagen o documento por el contenido). Con BD: `Manual` (índice, entrada, crear, guardar, eliminar, ordenar, biblioteca con sus usos; cada escritura responde el índice) y `Recursos` (archivos en `MANUAL_ARCHIVOS_DIR`: subida por partes de 8 MB, URL firmada). Endpoints en `Controller/ManualController` (`/api/manual`; leer, cualquiera con sesión; editar pide `manual.editar`). |
| `Metadata/` | Metadata que el frontend guarda en el navegador (ADR-036): la configuración de cada entidad, sincronizada con su mapeo por `EntityConfigSynchronizer` (`entidades()`: las configurables); revisiones publicadas (`revision_metadata`, entidad `RevisionMetadata`). Puro: `Estado` (lo publicado: huellas y revisión de cada cosa; `cambios()`, `siguiente()`, `manifiesto()`), `Cambios`, `Huellas` (sha256 canónico), `ModoPublicacion` (`METADATA_PUBLICACION`), `Origen`. Con BD: `HuellasVigentes` (SDL guardado por compilación en `cache.metadata`; configuración por DBAL, sin código por entidad), `RegistroRevisiones` (crea la siguiente con cerrojo de PostgreSQL y avisa por Mercure en `/metadata`), `PublicacionMetadata` (cuándo se publica: schema siempre; configuración al guardar o a mano). `VigilanteConfiguracion` (`onFlush`: anota las `ConfiguracionDelCliente`) + `PublicarAlTerminar` (una revisión por petición/comando), `CabeceraRevision` (`X-Metadata-Revision`). Endpoints en `Controller/MetadataController` (`/api/metadata`; `/publicacion` pide `config.editar`); comando `app:metadata:revisar [--sincronizar]` (entrypoint). |
| `Sincronizacion/` | Sincronización temporal con el legado (ADR-042; guía de operación en `Sincronizacion/README.md`). `Nuevo/` lleva al legado lo que cambia aquí; `Legado/` trae lo que cambia allá (`ImportadorLegado`, `ActualizadorBoletos`, `ConexionLegado`; varias instancias, cada una con su cola, y solo la principal escribe: `Instancias`, `NoEsPrincipal`, ADR-084); `Ciclo`, `Conciliador`, `Interruptor`, `BarrerSalidasLegado`. `Legado/Importacion/` es el motor que escribe una salida del legado con su árbol (ADR-056; antes `App\Migration`): `Migrador` (por salida, en su transacción), `Mapeador` (fila del legado → fila nueva, puro), `EstadoSalidaLegado` (puro: el estado de una salida ya migrada no retrocede, ADR-074), `DependenciasLegado` (empresa, estación, bus, cliente, usuario… a demanda), `RutasLegado`/`RutaLegada` (ADR-030), `InferenciaBus` (bus inferido, control en `salida_bus_inferido`, ADR-027), `EncomiendasLegado`/`EncomiendaLegada` (ADR-035), `MigradorIAM` + `RolesUsuarioLegado` (puestos y alcance del legado, ADR-052), `LectorLegado`, `PdoLegado` (reconecta) y `SondaLegado` (crea la conexión solo al usarla). Administración (ADR-081): `AdministracionSincronizacion` + `AdministracionSincronizacionController` (`/api/sincronizacion/administracion`). Comandos en `Comando/`: `app:sincronizar`, `app:sincronizacion:*`, `app:acceso:alcance-legado`, `app:encomienda:legado`. La migración masiva ya se hizo y su código se quitó: no hay segundo entity manager ni entidades del legado. |
| `Command/` | Comandos de consola que no son de un módulo: configuración y credenciales de Forcon y Cybersource, metadata, croquis, geografía, purgas, cuenta de pruebas, neutralizar una copia de la base de la VPS (`app:copia:neutralizar`, ADR-084). |
| `Doctrine/`, `GraphQL/` | Filtro multi-empresa, función `CAST`, `Schema/ExclusionConstraintsSchemaManager` (ignora lo que solo vive en migraciones: las restricciones de exclusión `ex_*`, ADR-030, y los índices `nat_*` con clase de operadores o GIN sobre una expresión, ADR-056) e `IndicesCubiertos`; tipos GraphQL `Date` (fecha `AAAA-MM-DD`) y `Time` (hora `HH:mm`, columnas `TIME`), elegidos por `Type/Converter/DateTypeConverter`, `IconName` (nombre de Iconify de un ícono de Material Symbols; las propiedades con `#[App\Attribute\IconName]`, como `Enclave.icon`; el formulario genérico las edita con `IconPicker`) y `Color` (rampa de la paleta del frontend, `App\Attribute\Color::RAMPAS`; las propiedades con `#[App\Attribute\Color]`, como `Empresa.color`; el formulario genérico las edita con `ColorPicker`), por `Type/Converter/AttributeScalarTypeConverter` (atributo → escalar en su `ESCALARES`). |

Reglas de la casa:

- Un rechazo del dominio (`VentaRechazada`, `SalidaRechazada`…) extiende `App\Excepcion\Rechazo`; el controlador no lo atrapa para traducirlo (lo hace `RechazoComoJson`). Los parámetros de filtros y reportes se leen con `App\Http\Parametros` (`ParametroInvalido`, 400).
- `label` nunca es escribible: se calcula (`getNombre()`/`getName()`/id).
- El valor de `ApiToken.token` nunca se expone por la API; solo lo devuelve el login.
- Repositorios: solo si tienen consultas propias o se inyectan (`ApiToken`, `Usuario`, `EntityConfiguration`); si no, `$em->getRepository(Clase::class)`. Persistir con el `EntityManager`.
- Cambios de contrato: exportar el schema antes y después (`bin/console api:graphql:export`) y revisar el diff.

---

## Development Environment

All commands must be executed inside Docker containers unless explicitly stated otherwise.

### Start Environment

```bash
docker compose up -d
```

### Stop Environment

```bash
docker compose down
```

### Rebuild Containers

```bash
docker compose up -d --build
```

### Enter Backend Container

```bash
docker compose exec backend sh
```

---

## Important Services

| Service  | Purpose              |
| -------- | -------------------- |
| backend  | Symfony API          |
| frontend | Frontend application |
| database | PostgreSQL           |

Never rename services without updating every Docker, Symfony and GraphQL reference.

---

## Symfony Rules

### Controllers

- Keep controllers thin.
- Business logic must not live in controllers.
- Delegate work to services.

### Services

- Prefer constructor injection.
- Do not use service locators.
- Avoid static services.

### Configuration

- Prefer configuration through environment variables.
- Do not hardcode URLs, credentials or ports.

### Events

- Prefer Symfony events when communication between modules is needed.
- Avoid tight coupling between bounded contexts.

---

## Doctrine Rules

### Entities

- Use PHP attributes.
- Do not use Doctrine annotations.
- Prefer typed properties.
- Prefer DateTimeImmutable.

Example:

```php
#[ORM\Column]
private string $name;
```

### Repositories

- Keep repositories focused on persistence.
- Do not place business logic in repositories.

### Migrations

When changing entities:

1. Generate migration.
2. Review generated SQL.
3. Never modify already executed migrations.

Generate migration:

```bash
docker compose exec backend php bin/console doctrine:migrations:diff
```

Execute migration:

```bash
docker compose exec backend php bin/console doctrine:migrations:migrate --no-interaction
```

---

## GraphQL Rules

### Schema

- Keep schema explicit.
- Avoid exposing Doctrine entities directly.
- Use DTOs when appropriate.

### Resolvers

- Resolvers must remain thin.
- Business logic belongs in services.

### N+1 Queries

When loading related entities:

- Prefer DataLoader patterns.
- Avoid N+1 database queries.

### Breaking Changes

Do not:

- Rename fields.
- Remove fields.
- Change scalar types.

Unless explicitly requested.

---

## Coding Standards

### PHP

- Follow PSR-12.
- Use strict types.

Every PHP file should start with:

```php
declare(strict_types=1);
```

### Naming

Classes:

```php
UserService
CreateUserMutation
UserRepository
```

Methods:

```php
createUser()
findByEmail()
```

### Avoid

- Global state
- Static mutable state
- Hidden side effects
- Duplicate code

---

## Testing

Whenever code changes:

### Cuenta de desarrollo

No hay cuenta fija: `make e2e-usuario` crea (o reinicia) la cuenta `pruebas`, con rol de sistema sobre todo, y deja sus credenciales en `.env.e2e.local` (fuera de git). `make -s e2e-token` imprime un Bearer. `doctrine:fixtures:load` deja además usuarios de ejemplo (`UserFixtures`). El comando no hace nada en producción.

### Unit Tests

```bash
docker compose exec backend php bin/phpunit
```

### Specific Test

```bash
docker compose exec backend php bin/phpunit tests/Path/To/Test.php
```

New business logic should include tests.

---

## Static Analysis

> **Estado actual (2026-09):** `phpstan/phpstan` no está en `composer.json` (solo la dependencia transitiva `phpstan/phpdoc-parser`). El comando de abajo fallará hasta que se instale el paquete real — no asumas que hay static analysis corriendo en CI.

Before considering work complete:

```bash
docker compose exec backend php vendor/bin/phpstan analyse
```

If PHP CS Fixer exists:

```bash
docker compose exec backend php vendor/bin/php-cs-fixer fix --dry-run
```

---

## Performance Rules

Avoid:

- Loading entire tables.
- Unbounded collections.
- N+1 queries.
- Expensive queries inside loops.

Prefer:

- Pagination.
- Explicit projections.
- Indexed searches.
- Batch loading.

---

## Security Rules

Never:

- Commit secrets.
- Commit `.env.local`.
- Log passwords.
- Log JWT secrets.
- Disable authentication without explicit request.
- Check roles (`ROLE_ADMIN`, `ROLE_SUPER_ADMIN`) for authorization: every action asks for its capability (`isGranted('venta.vender', $ubicacion)`), and a new one is added to `App\Acceso\Capacidad` (or to the entity's `#[Recurso]`) — `CatalogoTest` fails if the code asks for one that does not exist (ADR-039).
- Leave a new API Platform resource without `#[Recurso]`: `SeguridadPorDefecto` denies everything except reading by default.

Treat all external input as untrusted.

Validate and sanitize user input.

---

## Docker Rules

Do not:

- Change exposed ports without request.
- Rename containers without updating references.
- Modify database volumes without explicit request.

Prefer Docker Compose commands over host commands.

---

## Before Completing Any Task

Checklist:

- Code compiles.
- Tests pass.
- PHPStan passes.
- GraphQL schema remains valid.
- Migration created if entities changed.
- No secrets added.
- No unrelated files modified.

---

## Files Requiring Extra Caution

- compose.yaml
- docker-compose.yml
- .env
- .env.local
- config/services.yaml
- config/routes/\*
- migrations/\*
- graphql schema definitions

Review changes carefully before modifying these files.

---

## Agent Behavior

When implementing changes:

1. Read existing code before modifying it.
2. Follow existing architectural patterns.
3. Prefer minimal changes over large refactors.
4. Do not introduce new dependencies unless necessary.
5. Explain architectural tradeoffs when relevant.
6. Do not rewrite working code without a reason.
7. Preserve backwards compatibility whenever possible.
