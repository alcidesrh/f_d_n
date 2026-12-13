<?php

declare(strict_types=1);

namespace App\Acceso;

use App\Entity\Enum\Dispensa;

/**
 * Catálogo de capacidades del dominio (ADR-039): lo que el código exige con
 * `isGranted()`. Vive en el código porque solo el código las consulta; los
 * roles (datos) las agrupan y las asignaciones las conceden con un alcance.
 *
 * Las del CRUD genérico (`{recurso}.ver|editar|eliminar`) no están aquí:
 * salen del atributo `#[Recurso]` de cada entidad (`Catalogo\CatalogoRecursos`).
 * Si un recurso usa un código de este enum (`ruta.editar`, `boleto.ver`), vale
 * la definición de aquí.
 */
enum Capacidad: string
{
    case VENTA_VENDER = 'venta.vender';
    case VENTA_CORTESIA = 'venta.cortesia';
    case VENTA_SIN_FACTURA = 'venta.sin_factura';

    case BOLETO_VER = 'boleto.ver';
    case BOLETO_ANULAR = 'boleto.anular';
    case BOLETO_REASIGNAR = 'boleto.reasignar';
    case BOLETO_CANCELAR = 'boleto.cancelar';
    case BOLETO_CHEQUEAR = 'boleto.chequear';

    case SALIDA_VER = 'salida.ver';
    case SALIDA_CREAR = 'salida.crear';
    case SALIDA_EDITAR = 'salida.editar';
    case SALIDA_CANCELAR = 'salida.cancelar';
    case SALIDA_ELIMINAR = 'salida.eliminar';
    case SALIDA_ABORDAR = 'salida.abordar';
    case SALIDA_INICIAR = 'salida.iniciar';
    case SALIDA_FINALIZAR = 'salida.finalizar';

    case RUTA_EDITAR = 'ruta.editar';

    case ENCOMIENDA_VER = 'encomienda.ver';
    case ENCOMIENDA_REGISTRAR = 'encomienda.registrar';
    case ENCOMIENDA_INTERNA = 'encomienda.interna';
    case ENCOMIENDA_EMBARCAR = 'encomienda.embarcar';
    case ENCOMIENDA_ENTREGAR = 'encomienda.entregar';
    case ENCOMIENDA_ANULAR = 'encomienda.anular';
    case ENCOMIENDA_ESPECIALES = 'encomienda.especiales';

    case AGENCIA_DEPOSITAR = 'agencia.depositar';
    case AGENCIA_ACREDITAR = 'agencia.acreditar';
    case AGENCIA_LOGISTICA = 'agencia.logistica';

    case REPORTE_VENTAS = 'reporte.ventas';
    case REPORTE_ENCOMIENDAS = 'reporte.encomiendas';

    case PAGINA_ADMINISTRAR = 'pagina.administrar';

    case PAGO_VER = 'pago.ver';
    case PAGO_REEMBOLSAR = 'pago.reembolsar';
    case PAGO_ENLACE = 'pago.enlace';

    case CONFIG_EDITAR = 'config.editar';
    case CONFIG_PROVEEDORES = 'config.proveedores';
    case SISTEMA_COMANDOS = 'sistema.comandos';

    case IAM_VER = 'iam.ver';
    case IAM_ASIGNAR = 'iam.asignar';
    case IAM_ROLES = 'iam.roles';
    case IAM_SUPLANTAR = 'iam.suplantar';

    case AUTORIZACION_APROBAR = 'autorizacion.aprobar';

    case BITACORA_VER = 'bitacora.ver';
    case BITACORA_USUARIOS = 'bitacora.usuarios';
    case BITACORA_CONFIGURAR = 'bitacora.configurar';

    case CHAT_PREDETERMINADOS = 'chat.predeterminados';

    case CORREO_EXTERNO = 'correo.externo';

    case AFECTACION_REPORTAR = 'afectacion.reportar';
    case AFECTACION_REPORTAR_FLOTA = 'afectacion.reportar_flota';
    case AFECTACION_INFORMATICA = 'afectacion.informatica';
    case AFECTACION_INSUMOS = 'afectacion.insumos';
    case AFECTACION_INSTALACIONES = 'afectacion.instalaciones';
    case AFECTACION_FLOTA = 'afectacion.flota';
    case AFECTACION_SUPERVISAR = 'afectacion.supervisar';
    case AFECTACION_TIPOS = 'afectacion.tipos';

    case INVENTARIO_VER = 'inventario.ver';
    case INVENTARIO_MOVER = 'inventario.mover';
    case INVENTARIO_AJUSTAR = 'inventario.ajustar';
    case INVENTARIO_ARTICULOS = 'inventario.articulos';

    case COMBUSTIBLE_PRECIOS = 'combustible.precios';

    case MANUAL_EDITAR = 'manual.editar';

    case PILOTO_APP = 'piloto.app';
    case PILOTO_LOGISTICA = 'piloto.logistica';
    case PILOTO_ADMINISTRACION = 'piloto.administracion';

    public function nombre(): string
    {
        return match ($this) {
            self::VENTA_VENDER => 'Vender boletos (taquilla o agencia)',
            self::VENTA_CORTESIA => 'Emitir cortesías (sin cobro)',
            self::VENTA_SIN_FACTURA => 'Vender sin factura electrónica (contingencia)',
            self::BOLETO_VER => 'Ver boletos y ventas',
            self::BOLETO_ANULAR => 'Anular boletos',
            self::BOLETO_REASIGNAR => 'Reasignar boletos',
            self::BOLETO_CANCELAR => 'Cancelar boletos (no viaja) y revertirlos',
            self::BOLETO_CHEQUEAR => 'Chequear boletos al abordar',
            self::SALIDA_VER => 'Ver salidas, su detalle y manifiestos',
            self::SALIDA_CREAR => 'Programar salidas y administrar esquemas',
            self::SALIDA_EDITAR => 'Editar salidas',
            self::SALIDA_CANCELAR => 'Anular salidas',
            self::SALIDA_ELIMINAR => 'Eliminar salidas',
            self::SALIDA_ABORDAR => 'Poner salidas en abordaje',
            self::SALIDA_INICIAR => 'Iniciar salidas',
            self::SALIDA_FINALIZAR => 'Finalizar salidas',
            self::RUTA_EDITAR => 'Editar rutas y sus paradas',
            self::ENCOMIENDA_VER => 'Ver encomiendas',
            self::ENCOMIENDA_REGISTRAR => 'Registrar encomiendas',
            self::ENCOMIENDA_INTERNA => 'Registrar encomiendas internas (sin cobro)',
            self::ENCOMIENDA_EMBARCAR => 'Embarcar y desembarcar encomiendas',
            self::ENCOMIENDA_ENTREGAR => 'Entregar encomiendas',
            self::ENCOMIENDA_ANULAR => 'Anular encomiendas',
            self::ENCOMIENDA_ESPECIALES => 'Administrar el catálogo de encomiendas especiales',
            self::AGENCIA_DEPOSITAR => 'Registrar depósitos y consultar saldos de agencias',
            self::AGENCIA_ACREDITAR => 'Acreditar o rechazar depósitos de agencias',
            self::AGENCIA_LOGISTICA => 'Logística de agencias: ser el contacto de las agencias en el chat de su app',
            self::REPORTE_VENTAS => 'Reportes de venta y tablero de gestión',
            self::REPORTE_ENCOMIENDAS => 'Reportes de caja de encomiendas',
            self::PAGINA_ADMINISTRAR => 'Compras en línea y configuración de la página web',
            self::PAGO_VER => 'Buscar y ver las transacciones con tarjeta en la pasarela (Cybersource)',
            self::PAGO_REEMBOLSAR => 'Devolver cobros con tarjeta de las compras en línea (anulación o reembolso)',
            self::PAGO_ENLACE => 'Generar enlaces de cobro con tarjeta (pagos sueltos a una empresa, con o sin factura)',
            self::CONFIG_EDITAR => 'Configurar la aplicación (entidades, menús, administración, publicación)',
            self::CONFIG_PROVEEDORES => 'Configurar el certificador FEL (Forcon) y la pasarela de pago (Cybersource)',
            self::SISTEMA_COMANDOS => 'Ejecutar comandos del sistema y acciones sobre el legado (migraciones de la base, sincronización, mantenimiento)',
            self::IAM_VER => 'Ver usuarios, roles y asignaciones',
            self::IAM_ASIGNAR => 'Otorgar y revocar asignaciones de roles',
            self::IAM_ROLES => 'Crear y editar roles',
            self::IAM_SUPLANTAR => 'Entrar como otro usuario y configurar la suplantación (solo administradores del sistema)',
            self::AUTORIZACION_APROBAR => 'Aprobar o rechazar autorizaciones (pases de un solo uso)',
            self::BITACORA_VER => 'Ver lo anulado y las bitácoras en el detalle de venta',
            self::BITACORA_USUARIOS => 'Ver la bitácora diaria de los usuarios (todo lo que hizo cada uno en el día)',
            self::BITACORA_CONFIGURAR => 'Configurar la bitácora diaria (nivel, retención y usuarios seguidos)',
            self::CHAT_PREDETERMINADOS => 'Configurar los mensajes predeterminados del chat',
            self::CORREO_EXTERNO => 'Enviar correos a direcciones de fuera de la empresa',
            self::AFECTACION_REPORTAR => 'Reportar afectaciones de la estación (equipos, red, insumos, instalaciones)',
            self::AFECTACION_REPORTAR_FLOTA => 'Reportar averías y desgaste de los buses',
            self::AFECTACION_INFORMATICA => 'Atender afectaciones de informática (computadoras, impresoras, red e internet)',
            self::AFECTACION_INSUMOS => 'Atender afectaciones de insumos (papel, tóner y consumibles de la estación)',
            self::AFECTACION_INSTALACIONES => 'Atender afectaciones de instalaciones (energía, agua, local y mobiliario)',
            self::AFECTACION_FLOTA => 'Atender afectaciones de la flota (averías, llantas y repuestos)',
            self::AFECTACION_SUPERVISAR => 'Supervisar afectaciones: ver todas las de su alcance y recibir las que escalan sin resolver',
            self::AFECTACION_TIPOS => 'Configurar los tipos de afectación (quién reporta, quién atiende, prioridad y centinela)',
            self::INVENTARIO_VER => 'Ver las existencias y los movimientos de los almacenes',
            self::INVENTARIO_MOVER => 'Registrar entradas, salidas, envíos y recepciones en los almacenes',
            self::INVENTARIO_AJUSTAR => 'Contar y ajustar las existencias de los almacenes',
            self::INVENTARIO_ARTICULOS => 'Mantener los artículos, los almacenes y sus mínimos',
            self::COMBUSTIBLE_PRECIOS => 'Registrar el precio del combustible del día (costo de las salidas)',
            self::MANUAL_EDITAR => 'Editar el manual de uso: temas, tutoriales y sus videos, imágenes y documentos',
            self::PILOTO_APP => 'Usar la app del piloto: sus salidas, sus avisos, reportar afectaciones del bus y hablar con logística',
            self::PILOTO_LOGISTICA => 'Logística de pilotos: atender sus afectaciones, escribirles y ser su contacto en el chat',
            self::PILOTO_ADMINISTRACION => 'Administración de pilotos: recibir sus afectaciones urgentes y escribirles',
        };
    }

    public function area(): string
    {
        return match (explode('.', $this->value)[0]) {
            'venta' => 'Venta',
            'boleto' => 'Boletos',
            'salida' => 'Salidas',
            'ruta' => 'Rutas y tarifas',
            'encomienda' => 'Encomiendas',
            'agencia' => 'Agencias',
            'reporte' => 'Reportes',
            'pagina', 'pago' => 'Página web',
            'config' => 'Configuración',
            'iam', 'autorizacion' => 'Accesos',
            'bitacora' => 'Auditoría',
            'chat' => 'Chat',
            'correo' => 'Correo',
            'afectacion', 'inventario' => 'Logística',
            'combustible' => 'Flota',
            'manual' => 'Manual de uso',
            'piloto' => 'Pilotos',
            default => 'Sistema',
        };
    }

    /**
     * Por qué se acota esta capacidad: la empresa del registro y la estación
     * donde ocurre la operación. Sin dimensiones, cualquier asignación vigente
     * del rol la concede.
     *
     * @return list<Dimension>
     */
    public function dimensiones(): array
    {
        return match ($this) {
            self::VENTA_VENDER, self::VENTA_CORTESIA, self::VENTA_SIN_FACTURA,
            self::BOLETO_VER, self::BOLETO_ANULAR, self::BOLETO_REASIGNAR, self::BOLETO_CANCELAR, self::BOLETO_CHEQUEAR,
            self::SALIDA_ABORDAR, self::SALIDA_INICIAR, self::SALIDA_FINALIZAR,
            self::ENCOMIENDA_VER, self::ENCOMIENDA_REGISTRAR, self::ENCOMIENDA_INTERNA, self::ENCOMIENDA_EMBARCAR,
            self::ENCOMIENDA_ENTREGAR, self::ENCOMIENDA_ANULAR,
            self::REPORTE_VENTAS, self::REPORTE_ENCOMIENDAS,
            self::IAM_ASIGNAR, self::AUTORIZACION_APROBAR,
            self::AFECTACION_REPORTAR, self::AFECTACION_INFORMATICA, self::AFECTACION_INSUMOS, self::AFECTACION_INSTALACIONES => [Dimension::EMPRESA, Dimension::ESTACION],
            self::INVENTARIO_VER, self::INVENTARIO_MOVER, self::INVENTARIO_AJUSTAR => [Dimension::EMPRESA, Dimension::ESTACION],
            self::SALIDA_VER, self::SALIDA_CREAR, self::SALIDA_EDITAR, self::SALIDA_CANCELAR, self::SALIDA_ELIMINAR,
            self::BITACORA_VER,
            self::PAGO_VER, self::PAGO_REEMBOLSAR, self::PAGO_ENLACE,
            self::AFECTACION_REPORTAR_FLOTA, self::AFECTACION_FLOTA, self::AFECTACION_SUPERVISAR => [Dimension::EMPRESA],
            self::INVENTARIO_ARTICULOS => [Dimension::EMPRESA],
            self::PILOTO_APP, self::PILOTO_LOGISTICA, self::PILOTO_ADMINISTRACION => [Dimension::EMPRESA],
            default => [],
        };
    }

    /**
     * De qué reglas puede dispensar una autorización al operar con esta
     * capacidad (ADR-040, ADR-058). Vacío: no se autoriza por excepción.
     *
     * @return list<Dispensa>
     */
    public function dispensas(): array
    {
        return match ($this) {
            self::BOLETO_ANULAR, self::BOLETO_REASIGNAR => [Dispensa::PERMISO, Dispensa::LIMITE, Dispensa::HORA, Dispensa::ESTADO],
            self::VENTA_CORTESIA => [Dispensa::PERMISO, Dispensa::LIMITE],
            self::ENCOMIENDA_ANULAR => [Dispensa::ESTADO],
            default => [],
        };
    }

    /** @return list<Limite> los límites que un rol puede fijarle (los que bloquean y los de aviso) */
    public function limites(): array
    {
        return array_values(array_filter(Limite::cases(), fn(Limite $l) => $l->capacidad() === $this));
    }

    /** El límite que la detiene (y del que dispensa una autorización), si tiene. */
    public function limiteQueBloquea(): ?Limite
    {
        foreach ($this->limites() as $l) {
            if ($l->bloquea()) {
                return $l;
            }
        }

        return null;
    }
}
