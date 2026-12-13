import { createRouter, createWebHistory } from "vue-router";
import { loginHacia } from "@/core/auth/redirect";
import { usarRouter } from "@/core/auth/unauthorized";
import { useSessionStore } from "@/core/auth/session";
import { useAccesoStore } from "@/core/acceso/store";
import { notify } from "@/core/notify";
import { esAppAgencia, rutaDeLaAppAgencia } from "@/core/agencia/app";
import { esAppPiloto, rutaDeLaAppPiloto } from "@/core/piloto/app";
import { useNavigationHistoryStore } from "@/app/layout/navigationHistory";
import { correoDeRuta, destinoDeRuta, useVentanaChat } from "@/features/chat/ventana";

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior() {
    return { top: 0 };
  },
  routes: [
    {
      path: "/",
      name: "dashboard",
      component: () => import("@/features/dashboard/DashboardPage.vue"),
      meta: {
        title: "Tablero de gestión",
        label: "Tablero",
        icon: "dashboard-outline",
      },
    },
    {
      path: "/login",
      name: "login",
      component: () => import("@/features/auth/LoginPage.vue"),
      meta: {
        layout: "blank",
        title: "Iniciar Sesión",
        label: "Iniciar sesión",
        icon: "login",
        public: true,
      },
    },
    {
      path: "/mi-cuenta",
      name: "mi-cuenta",
      component: () => import("@/features/cuenta/MiCuentaPage.vue"),
      meta: {
        title: "Mi cuenta",
        label: "Mi cuenta",
        icon: "manage-accounts-outline",
        // La sección va en `?seccion=`: cambiarla no rearma la página.
        conservar: true,
      },
    },
    {
      path: "/form/build",
      name: "form_build",
      component: () => import("@/features/form-builder/FormBuilderPage.vue"),
      meta: {
        capacidad: "config.editar",
        title: "Constructor de formularios",
        label: "Constructor de formularios",
        icon: "dynamic-form-outline",
        panel: {
          component: () => import("@/features/form-builder/FormBuilderPanel.vue"),
          width: 350,
        },
      },
    },
    {
      path: "/administracion",
      name: "administracion",
      component: () => import("@/features/administracion/AdministracionPage.vue"),
      meta: {
        title: "Administración",
        label: "Administración",
        icon: "admin-panel-settings-outline",
      },
    },
    {
      path: "/configuracion/entidades/:entidad",
      name: "entity-config",
      props: true,
      component: () => import("@/features/entity-config/EntityConfigPage.vue"),
      meta: {
        capacidad: "config.editar",
        title: "Configuración de entidades",
        label: "Config. entidades",
        icon: "tune",
      },
    },
    {
      path: "/configuracion/publicacion",
      name: "metadata-publicacion",
      component: () => import("@/features/metadata-publicacion/PublicacionPage.vue"),
      meta: {
        capacidad: "config.editar",
        title: "Publicación de la configuración",
        label: "Publicar configuración",
        icon: "published-with-changes",
      },
    },
    {
      path: "/administracion/programador",
      name: "administracion-programador",
      component: () => import("@/features/programador-tareas/ProgramadorPage.vue"),
      meta: {
        capacidad: "config.editar",
        title: "Programador de tareas",
        label: "Programador de tareas",
        icon: "schedule",
      },
    },
    {
      path: "/administracion/sincronizacion",
      name: "administracion-sincronizacion",
      component: () => import("@/features/sincronizacion-admin/SincronizacionPage.vue"),
      meta: {
        capacidad: "config.editar",
        title: "Migración y sincronización",
        label: "Migración y sincronización",
        icon: "sync",
      },
    },
    {
      path: "/administracion/sistema",
      name: "administracion-sistema",
      component: () => import("@/features/sistema/SistemaPage.vue"),
      meta: {
        capacidad: "config.editar",
        title: "Sistema",
        label: "Sistema",
        icon: "dns-outline",
      },
    },
    // La pantalla vieja del programador (ADR-044) se reemplazó (ADR-081).
    { path: "/configuracion/programador", redirect: { name: "administracion-programador" } },
    {
      path: "/configuracion/menus",
      name: "menu-builder",
      component: () => import("@/features/menu-builder/MenuBuilderPage.vue"),
      meta: {
        capacidad: "menu.editar",
        title: "Menús de navegación",
        label: "Menús",
        icon: "account-tree-outline",
      },
    },
    {
      path: "/configuracion/roles",
      name: "acceso-roles",
      component: () => import("@/features/acceso/RolesPage.vue"),
      meta: {
        capacidad: "iam.ver",
        title: "Roles",
        label: "Roles",
        icon: "badge-outline",
      },
    },
    {
      path: "/configuracion/accesos",
      name: "accesos",
      component: () => import("@/features/acceso/AccesosPage.vue"),
      meta: {
        capacidad: "iam.ver",
        title: "Accesos",
        label: "privilegios",
        icon: "shield-person-outline",
      },
    },
    {
      path: "/configuracion/forcon",
      name: "configuracion-forcon",
      component: () => import("@/features/proveedores/ForconPage.vue"),
      meta: {
        capacidad: "config.proveedores",
        title: "Certificador FEL (Forcon)",
        label: "Certificador FEL",
        icon: "verified-outline",
      },
    },
    {
      path: "/configuracion/correo",
      name: "configuracion-correo",
      component: () => import("@/features/proveedores/CorreoPage.vue"),
      meta: {
        capacidad: "config.proveedores",
        title: "Correo (MailPace)",
        label: "Correo",
        icon: "mail-outline",
      },
    },
    {
      path: "/configuracion/cybersource",
      name: "configuracion-cybersource",
      component: () => import("@/features/proveedores/CybersourcePage.vue"),
      meta: {
        capacidad: "config.proveedores",
        title: "Pasarela de pago (Cybersource)",
        label: "Pasarela de pago",
        icon: "credit-card-outline",
      },
    },
    {
      path: "/configuracion/bitacora-diaria",
      name: "configuracion-bitacora-diaria",
      component: () => import("@/features/bitacora-diaria/ConfiguracionBitacoraPage.vue"),
      meta: {
        capacidad: "bitacora.configurar",
        title: "Configuración de la bitácora diaria",
        label: "Bitácora diaria",
        icon: "manage-history-outline",
      },
    },
    {
      path: "/configuracion/suplantacion",
      name: "configuracion-suplantacion",
      component: () => import("@/features/suplantacion/ConfiguracionSuplantacionPage.vue"),
      meta: {
        capacidad: "iam.suplantar",
        title: "Suplantación de usuarios",
        label: "Suplantación de usuarios",
        icon: "switch-account",
      },
    },
    {
      path: "/auditoria/bitacora-diaria",
      name: "bitacora-diaria",
      component: () => import("@/features/bitacora-diaria/BitacoraDiariaPage.vue"),
      meta: {
        capacidad: "bitacora.usuarios",
        title: "Bitácora diaria de usuarios",
        label: "Bitácora diaria",
        icon: "history",
      },
    },
    {
      path: "/configuracion/mensajes-predeterminados",
      name: "mensajes-predeterminados",
      component: () => import("@/features/chat/predeterminados/MensajesPredeterminadosPage.vue"),
      meta: {
        capacidad: "chat.predeterminados",
        title: "Mensajes predeterminados",
        label: "Mensajes predeterminados",
        icon: "campaign-outline",
      },
    },
    {
      path: "/configuracion/usuarios/:id(-?\\d+)/accesos",
      name: "acceso-usuario",
      props: (r) => ({ id: Number(r.params.id) }),
      component: () => import("@/features/acceso/UsuarioAccesosPage.vue"),
      meta: {
        capacidad: "iam.ver",
        title: "Accesos del usuario",
        label: "Accesos del usuario",
        icon: "person-outline",
      },
    },
    {
      path: "/venta",
      name: "venta",
      component: () => import("@/features/venta/VentaPage.vue"),
      meta: {
        capacidad: "venta.vender",
        title: "Venta de boletos",
        label: "Emitir Boleto",
        icon: "confirmation-number-outline",
      },
    },
    {
      path: "/boletos",
      name: "boletos",
      component: () => import("@/features/boleto/BoletosPage.vue"),
      meta: {
        capacidad: "boleto.ver",
        title: "Boletos",
        label: "Boletos",
        icon: "confirmation-number-outline",
        // Elegir una fecha cambia `?fecha=`: la página se queda, con sus filtros (sin rearmarse).
        conservar: true,
      },
    },
    {
      path: "/encomiendas",
      name: "encomiendas",
      component: () => import("@/features/encomienda/EncomiendasPage.vue"),
      meta: {
        capacidad: "encomienda.ver",
        title: "Encomiendas",
        label: "Encomiendas",
        icon: "inventory-2-outline",
      },
    },
    {
      path: "/encomiendas/registrar",
      name: "encomienda-registrar",
      component: () => import("@/features/encomienda/RegistrarEncomiendaPage.vue"),
      meta: {
        capacidad: "encomienda.registrar",
        title: "Registrar encomienda",
        label: "Registrar encomienda",
        icon: "package-2-outline",
      },
    },
    {
      path: "/encomiendas/salida",
      name: "encomienda-salida",
      component: () => import("@/features/encomienda/ProcesarSalidaPage.vue"),
      meta: {
        capacidad: "encomienda.embarcar",
        title: "Encomiendas por salida",
        label: "Procesar por salida",
        icon: "local-shipping-outline",
      },
    },
    {
      path: "/encomiendas/entregar",
      name: "encomienda-entregar",
      component: () => import("@/features/encomienda/EntregarEncomiendasPage.vue"),
      meta: {
        capacidad: "encomienda.entregar",
        title: "Entregar encomiendas",
        label: "Entregar",
        icon: "handshake-outline",
      },
    },
    {
      path: "/encomiendas/pendientes-envio",
      name: "encomienda-pendientes-envio",
      component: () => import("@/features/encomienda/PendientesEnvioPage.vue"),
      meta: {
        capacidad: "encomienda.ver",
        title: "Encomiendas pendientes de envío",
        label: "Pendientes de envío",
        icon: "pending-actions",
      },
    },
    {
      path: "/encomiendas/especiales",
      name: "encomienda-especiales",
      component: () => import("@/features/encomienda/EspecialesPage.vue"),
      meta: {
        capacidad: "encomienda.especiales",
        title: "Encomiendas especiales",
        label: "Especiales",
        icon: "category-outline",
      },
    },
    {
      path: "/salidas",
      name: "salidas",
      component: () => import("@/features/salida/SalidasPage.vue"),
      // Enlaces viejos `?vista=calendario`: la vista del calendario es su propia ruta.
      beforeEnter: (to) => (to.query.vista === "calendario" ? { name: "salidas-calendario", query: { ...to.query, vista: undefined } } : true),
      meta: {
        capacidad: "salida.ver",
        title: "Salidas",
        label: "Salidas",
        icon: "directions-bus-outline",
      },
    },
    {
      // Manual de uso: cualquiera con sesión; cada guía se muestra a quien encaja en su audiencia.
      path: "/ayuda/:guia?",
      name: "ayuda",
      component: () => import("@/features/ayuda/AyudaPage.vue"),
      meta: {
        title: "Ayuda",
        label: "Ayuda",
        icon: "help-outline",
      },
    },
    {
      // Manual de uso con videos (ADR-083): cualquiera con sesión lo lee; los borradores, solo quien lo edita.
      path: "/manual/:id(\\d+)?",
      name: "manual",
      component: () => import("@/features/manual/ManualPage.vue"),
      meta: {
        title: "Manual de uso",
        label: "Manual de uso",
        icon: "menu-book-outline",
      },
    },
    {
      path: "/manual/editar/:id(\\d+)?",
      name: "manual-editar",
      component: () => import("@/features/manual/ManualEditorPage.vue"),
      meta: {
        capacidad: "manual.editar",
        title: "Editar el manual",
        label: "Editar el manual",
        icon: "edit-note",
      },
    },
    {
      path: "/autorizaciones",
      name: "autorizaciones",
      component: () => import("@/features/autorizacion/AutorizacionesPage.vue"),
      // Cualquiera con sesión: pide las suyas; resolver exige `autorizacion.aprobar` (lo decide el backend).
      meta: {
        title: "Autorizaciones",
        label: "Autorizaciones",
        icon: "verified-user-outline",
      },
    },
    {
      // El calendario de salidas («Tablero» en el menú Salida): la misma pantalla que «Salidas», con el calendario.
      path: "/salidas/calendario",
      name: "salidas-calendario",
      component: () => import("@/features/salida/SalidasPage.vue"),
      meta: {
        capacidad: "salida.ver",
        title: "Calendario de salidas",
        label: "Calendario de salidas",
        icon: "calendar-view-week",
        // Otra fecha cambia `?fecha=`: la grilla se queda (sin pestañear ni perder los días elegidos).
        conservar: true,
      },
    },
    {
      path: "/rutas",
      name: "rutas",
      component: () => import("@/features/ruta/RutasPage.vue"),
      meta: {
        capacidad: "salida.ver",
        title: "Rutas",
        label: "Rutas",
        icon: "route",
      },
    },
    {
      path: "/rutas/:id(nueva|\\d+)",
      name: "ruta",
      component: () => import("@/features/ruta/RutaEditorPage.vue"),
      meta: {
        capacidad: "salida.ver",
        title: "Ruta",
        label: "Ruta",
        icon: "route",
      },
    },
    {
      path: "/tarifas/mapa",
      name: "tarifas-mapa",
      component: () => import("@/features/tarifa/TarifasMapaPage.vue"),
      meta: {
        capacidad: "salida.ver",
        title: "Tarifas en el mapa",
        label: "Tarifas en el mapa",
        icon: "map-outline",
      },
    },
    {
      path: "/seguimiento",
      name: "seguimiento",
      component: () => import("@/features/seguimiento/SeguimientoPage.vue"),
      meta: {
        capacidad: "salida.ver",
        title: "Buses en recorrido",
        label: "Seguimiento",
        icon: "location-on-outline",
      },
    },
    {
      path: "/flota/mantenimiento",
      name: "flota-mantenimiento",
      component: () => import("@/features/mantenimiento/MantenimientoPage.vue"),
      meta: {
        capacidad: "orden_mantenimiento.ver",
        title: "Mantenimiento de flota",
        label: "Mantenimiento",
        icon: "build-outline",
      },
    },
    {
      path: "/afectaciones",
      name: "afectaciones",
      component: () => import("@/features/afectacion/AfectacionesPage.vue"),
      // Lo que cada uno ve y puede hacer lo decide el backend por el tipo de cada afectación (ADR-070).
      meta: {
        capacidad: ["afectacion.reportar", "afectacion.reportar_flota", "afectacion.informatica", "afectacion.insumos", "afectacion.instalaciones", "afectacion.flota", "afectacion.supervisar", "afectacion.tipos"],
        title: "Afectaciones",
        label: "Afectaciones",
        icon: "report-outline",
      },
    },
    {
      // Gestión de la app de pilotos (ADR-085): cuentas y avisos a mano.
      path: "/pilotos/app",
      name: "pilotos-app",
      component: () => import("@/features/piloto/GestionPilotosPage.vue"),
      meta: { capacidad: ["piloto.ver", "piloto.logistica", "piloto.administracion"], title: "App de pilotos", label: "App de pilotos", icon: "mobile-outline" },
    },
    {
      // App de pilotos (ADR-085): solo se abre desde su APK (`core/piloto/app.ts`).
      path: "/piloto",
      name: "piloto",
      component: () => import("@/features/piloto/AvisosPilotoPage.vue"),
      meta: { capacidad: "piloto.app", title: "Avisos", label: "Avisos del piloto", icon: "notifications-outline" },
    },
    {
      path: "/piloto/reportar",
      name: "piloto-reportar",
      component: () => import("@/features/piloto/ReportarPilotoPage.vue"),
      meta: { capacidad: "piloto.app", title: "Reportar afectación", label: "Reportar afectación", icon: "report-outline" },
    },
    {
      path: "/piloto/salidas",
      name: "piloto-salidas",
      component: () => import("@/features/piloto/SalidasPilotoPage.vue"),
      meta: { capacidad: "piloto.app", title: "Mis salidas", label: "Mis salidas", icon: "calendar-month-outline" },
    },
    {
      // App de agencias (ADR-086): venta rápida desde su APK (`core/agencia/app.ts`).
      path: "/agencia",
      name: "agencia",
      component: () => import("@/features/agencia/app/VenderPage.vue"),
      meta: { capacidad: "venta.vender", title: "Vender", label: "Vender (app de agencias)", icon: "confirmation-number-outline" },
    },
    {
      path: "/agencia/rutas",
      name: "agencia-rutas",
      component: () => import("@/features/agencia/app/RutasPage.vue"),
      meta: { capacidad: "venta.vender", title: "Mis rutas" },
    },
    {
      path: "/agencia/asientos",
      name: "agencia-asientos",
      component: () => import("@/features/agencia/app/AsientosPage.vue"),
      meta: { capacidad: "venta.vender", title: "Asientos" },
    },
    {
      path: "/agencia/regreso",
      name: "agencia-regreso",
      component: () => import("@/features/agencia/app/RegresoPage.vue"),
      meta: { capacidad: "venta.vender", title: "Regreso" },
    },
    {
      path: "/agencia/detalle",
      name: "agencia-detalle",
      component: () => import("@/features/agencia/app/DetallePage.vue"),
      meta: { capacidad: "venta.vender", title: "Detalle de la compra" },
    },
    {
      path: "/agencia/resultado",
      name: "agencia-resultado",
      component: () => import("@/features/agencia/app/ResultadoPage.vue"),
      meta: { capacidad: "venta.vender", title: "Venta" },
    },
    {
      path: "/agencia/ventas",
      name: "agencia-ventas",
      component: () => import("@/features/agencia/app/VentasPage.vue"),
      meta: { capacidad: "venta.vender", title: "Ventas" },
    },
    {
      path: "/agencia/deposito",
      name: "agencia-deposito",
      component: () => import("@/features/agencia/app/DepositoPage.vue"),
      meta: { capacidad: "agencia.depositar", title: "Registrar depósito" },
    },
    {
      path: "/inventario",
      name: "inventario",
      component: () => import("@/features/inventario/InventarioPage.vue"),
      // Qué almacenes ve y qué puede hacer en cada uno lo decide el backend por dónde está cada almacén (ADR-071).
      meta: {
        capacidad: ["inventario.ver", "inventario.mover", "inventario.ajustar", "inventario.articulos"],
        title: "Inventario",
        label: "Inventario",
        icon: "inventory-2-outline",
      },
    },
    {
      path: "/seguimiento/reproducir",
      name: "seguimiento-reproducir",
      component: () => import("@/features/seguimiento/ReproduccionPage.vue"),
      meta: {
        capacidad: "salida.ver",
        title: "Reproducir trayectorias GPS",
        label: "Trayectorias GPS",
        icon: "replay",
        // Elegir otra salida cambia `?salida=`: el mapa se queda (sin pestañear ni volver a pedir el día).
        conservar: true,
      },
    },
    {
      path: "/salidas/programar",
      name: "salidas-programar",
      component: () => import("@/features/salida/ProgramadorPage.vue"),
      meta: {
        capacidad: "salida.crear",
        title: "Programar salidas",
        label: "Programar salidas",
        icon: "calendar-add-on-outline",
      },
    },
    {
      // Traslado de boletos (ADR-079): cambiar el bus con boletos o pasar pasajeros a otra salida (`?bus=` o `?salida=`).
      path: "/salidas/:id(\\d+)/traslado",
      name: "salida-traslado",
      component: () => import("@/features/salida/traslado/TrasladoPage.vue"),
      meta: {
        capacidad: "salida.editar",
        title: "Traslado de boletos",
        label: "Traslado de boletos",
        icon: "swap-horiz",
      },
    },
    {
      path: "/salidas/chequeo",
      name: "salidas-chequeo",
      component: () => import("@/features/salida/ChequeoPage.vue"),
      meta: {
        capacidad: ["boleto.chequear", "salida.abordar", "salida.iniciar", "salida.finalizar"],
        title: "Chequear boletos por salida",
        label: "Chequear boletos",
        icon: "how-to-reg-outline",
      },
    },
    {
      path: "/agencias/depositos/registrar",
      name: "agencia-depositos-registrar",
      component: () => import("@/features/agencia/RegistrarDepositoPage.vue"),
      meta: {
        capacidad: "agencia.depositar",
        title: "Registrar depósito de agencia",
        label: "Registrar depósito",
        icon: "savings-outline",
      },
    },
    {
      path: "/agencias/depositos",
      name: "agencia-depositos",
      component: () => import("@/features/agencia/DepositosPage.vue"),
      meta: {
        capacidad: ["agencia.depositar", "agencia.acreditar"],
        title: "Depósitos de agencia",
        label: "Buscar depósito",
        icon: "account-balance-outline",
      },
    },
    {
      path: "/agencias/saldos",
      name: "agencia-saldos",
      component: () => import("@/features/agencia/SaldosAgenciaPage.vue"),
      meta: {
        capacidad: ["agencia.depositar", "agencia.acreditar"],
        title: "Saldos de agencia",
        label: "Consultar saldos",
        icon: "account-balance-wallet-outline",
      },
    },
    {
      path: "/reporte/cuadre-venta-boletos",
      name: "reporte-cuadre-venta-boletos",
      component: () => import("@/features/reporte/CuadreVentaBoletosPage.vue"),
      meta: {
        capacidad: "reporte.ventas",
        title: "Cuadre de venta de boletos",
        label: "Cuadre de venta",
        icon: "request-quote-outline",
      },
    },
    {
      path: "/reporte/detalle-factura-boletos",
      name: "reporte-detalle-factura-boletos",
      component: () => import("@/features/reporte/DetalleFacturaBoletosPage.vue"),
      meta: {
        capacidad: "reporte.ventas",
        title: "Detalle de factura de boletos",
        label: "Detalle de facturas",
        icon: "receipt-long-outline",
      },
    },
    {
      path: "/reporte/cuadre-voucher",
      name: "reporte-cuadre-voucher",
      component: () => import("@/features/reporte/CuadreVoucherPage.vue"),
      meta: {
        capacidad: "reporte.ventas",
        title: "Cuadre de voucher",
        label: "Cuadre de voucher",
        icon: "confirmation-number-outline",
      },
    },
    {
      path: "/reporte/boleto-manifiesto-interno",
      name: "reporte-boleto-manifiesto-interno",
      component: () => import("@/features/reporte/ManifiestoSalidaPage.vue"),
      props: { tipo: "interno" },
      meta: {
        capacidad: "salida.ver",
        title: "Boleto Manifiesto Interno",
        label: "Boleto Manifiesto Interno",
        icon: "assignment-outline",
      },
    },
    {
      path: "/reporte/boleto-manifiesto-piloto",
      name: "reporte-boleto-manifiesto-piloto",
      component: () => import("@/features/reporte/ManifiestoSalidaPage.vue"),
      props: { tipo: "piloto" },
      meta: {
        capacidad: "salida.ver",
        title: "Boleto Manifiesto Piloto",
        label: "Boleto Manifiesto Piloto",
        icon: "sports-motorsports-outline",
      },
    },
    {
      path: "/reporte/encomienda-manifiesto",
      name: "reporte-encomienda-manifiesto",
      component: () => import("@/features/reporte/ManifiestoEncomiendasPage.vue"),
      meta: {
        capacidad: ["reporte.encomiendas", "encomienda.ver"],
        title: "Manifiesto de encomiendas",
        label: "Encomienda Manifiesto",
        icon: "local-shipping-outline",
      },
    },
    {
      path: "/reporte/encomienda-cuadre",
      name: "reporte-encomienda-cuadre",
      component: () => import("@/features/reporte/ReporteEncomiendaPage.vue"),
      props: { tipo: "cuadre" },
      meta: {
        capacidad: "reporte.encomiendas",
        title: "Cuadre de encomiendas",
        label: "Encomienda Cuadre",
        icon: "request-quote-outline",
      },
    },
    {
      path: "/reporte/encomienda-detalle-factura",
      name: "reporte-encomienda-detalle-factura",
      component: () => import("@/features/reporte/ReporteEncomiendaPage.vue"),
      props: { tipo: "detalle-factura" },
      meta: {
        capacidad: "reporte.encomiendas",
        title: "Detalle de factura de encomiendas",
        label: "Encomienda Detalle Factura",
        icon: "receipt-long-outline",
      },
    },
    {
      path: "/reporte/encomienda-detalle-general",
      name: "reporte-encomienda-detalle-general",
      component: () => import("@/features/reporte/ReporteEncomiendaPage.vue"),
      props: { tipo: "detalle-general" },
      meta: {
        capacidad: ["reporte.encomiendas", "encomienda.ver"],
        title: "Detalle general de encomiendas",
        label: "Encomienda Detalle General",
        icon: "list-alt-outline",
      },
    },
    {
      path: "/reporte/encomienda-guia-interna",
      name: "reporte-encomienda-guia-interna",
      component: () => import("@/features/reporte/ReporteEncomiendaPage.vue"),
      props: { tipo: "guia-interna" },
      meta: {
        capacidad: "reporte.encomiendas",
        title: "Detalle de guías internas",
        label: "Encomienda Guía Interna",
        icon: "assignment-ind-outline",
      },
    },
    {
      path: "/reporte/encomienda-pendientes-entrega",
      name: "reporte-encomienda-pendientes-entrega",
      component: () => import("@/features/reporte/ReporteEncomiendaPage.vue"),
      props: { tipo: "pendientes-entrega" },
      meta: {
        capacidad: ["reporte.encomiendas", "encomienda.ver"],
        title: "Encomiendas pendientes de entregar",
        label: "Encomienda Pendientes de Entrega",
        icon: "pending-actions",
      },
    },
    {
      // No empieza con /pagina: Caddy manda /pagina* a la página pública (backend).
      path: "/venta-en-linea",
      name: "venta-en-linea",
      component: () => import("@/features/pagina-web/PaginaWebPage.vue"),
      meta: {
        capacidad: "pagina.administrar",
        title: "Venta en línea (página web)",
        label: "Venta en línea",
        icon: "language",
      },
    },
    {
      // Búsqueda y detalle en la pasarela; las devoluciones piden además `pago.reembolsar` (ADR-075).
      path: "/pagos/transacciones",
      name: "transacciones-tarjeta",
      component: () => import("@/features/pago/TransaccionesPage.vue"),
      meta: {
        capacidad: "pago.ver",
        title: "Transacciones con tarjeta",
        label: "Transacciones con tarjeta",
        icon: "credit-card-outline",
      },
    },
    {
      // Enlaces de un solo pago con tarjeta a una empresa, con o sin factura (ADR-077).
      path: "/pagos/enlaces",
      name: "cobros-por-enlace",
      component: () => import("@/features/pago/EnlacesCobroPage.vue"),
      meta: {
        capacidad: "pago.enlace",
        title: "Cobros por enlace",
        label: "Cobros por enlace",
        icon: "add-link",
      },
    },
    {
      path: "/chat/:canal(\\d+)?",
      name: "chat",
      component: () => import("@/features/chat/ChatPage.vue"),
      meta: {
        title: "Mensajes",
        label: "Mensajes",
        icon: "forum-outline",
        conservar: true,
      },
    },
    {
      // El correo de la empresa (ADR-048) cohabita con el chat: la misma página y la misma ventana.
      path: "/correo/:correo(\\d+)?",
      name: "correo",
      component: () => import("@/features/chat/ChatPage.vue"),
      meta: {
        title: "Correo",
        label: "Correo",
        icon: "mail-outline",
        conservar: true,
      },
    },
    {
      path: "/lista/:entity?",
      name: "entity-list",
      props: true,
      component: () => import("@/features/entity-crud/ListPage.vue"),
      meta: {
        // Ver la entidad; sin ella es el selector de entidades: configurar la aplicación.
        recurso: { parametro: "entity", operacion: "ver", selector: "config.editar" },
        title: "Lista de entidad",
        label: "Entidades",
        icon: "table-rows-outline",
      },
    },
    {
      path: "/form/:entity/:id?",
      name: "entity-form",
      props: true,
      component: () => import("@/features/entity-crud/FormPage.vue"),
      meta: {
        // Crear exige editar la entidad; abrir uno que ya existe, verla (guardar lo exige la API).
        recurso: { parametro: "entity", operacion: "editar", registro: "id" },
        title: "Formulario de entidad",
        label: "Formulario",
        icon: "edit-document",
      },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "not-found",
      component: () => import("./NotFoundPage.vue"),
      meta: {
        layout: "blank",
        title: "Página no encontrada",
        label: "No encontrada",
        icon: "search-off",
      },
    },
  ],
});

// `core` no importa de `app`: el manejo del 401 recibe aquí el router (ADR-017).
usarRouter(router);

router.beforeEach(async (to, from) => {
  const session = useSessionStore();
  // DocumentDocument title
  const title = to.meta.title;
  document.title = title ? `${title} | FDN` : "FDN - Flotas de la Nación";

  // Auth guard
  const isPublic = to.meta.public === true;

  if (!session.isAuthenticated && !isPublic) {
    return loginHacia(to.fullPath);
  }

  if (session.isAuthenticated && isPublic) {
    return { name: esAppPiloto() ? "piloto" : esAppAgencia() ? "agencia" : "dashboard" };
  }

  // En el APK de pilotos (ADR-085) no hay más que sus pantallas y el chat.
  if (session.isAuthenticated && esAppPiloto() && !rutaDeLaAppPiloto(to.path)) {
    return { name: "piloto" };
  }
  // Y en el de agencias (ADR-086), la venta, sus secciones y el chat.
  if (session.isAuthenticated && esAppAgencia() && !rutaDeLaAppAgencia(to.path)) {
    return { name: "agencia" };
  }

  // Accesos (ADR-039): solo se esconde lo que la API igual negaría.
  if (session.isAuthenticated && !isPublic) {
    const acceso = useAccesoStore();
    await acceso.asegurar();
    if (acceso.cargado && !acceso.puedeEntrar(to)) {
      notify.warning("No tiene permiso para abrir esa pantalla.");
      return from.matched.length ? false : { name: "dashboard" };
    }
  }

  // Chat en esquina o flotante: `/chat` abre la ventana sobre la página actual.
  // En el teléfono no hay ventanas (`esVentana` es falso): el chat es su página, a pantalla completa.
  const ventana = useVentanaChat();
  if (to.name === "chat" && ventana.esVentana) {
    const { canal, adjuntar } = destinoDeRuta(to.params, to.query);
    ventana.abrir(canal ?? ventana.canal, adjuntar);
    return from.matched.length ? false : { name: "dashboard" };
  }
  if (to.name === "correo" && ventana.esVentana) {
    ventana.abrirCorreo(correoDeRuta(to.params) ?? ventana.correo);
    return from.matched.length ? false : { name: "dashboard" };
  }
});

router.afterEach((to) => {
  useNavigationHistoryStore().push(to);
  if (to.name !== "chat" && to.name !== "correo" && !to.meta.public) useVentanaChat().pagina = to.fullPath;
});
