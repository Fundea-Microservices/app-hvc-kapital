// ============================================================================
// CONSTRUCTOR DE MÓDULOS Y MENÚS DINÁMICOS · Contratos de administración
// Backend: /v1/ui/admin/** y /v1/auth/menus
// ============================================================================

import {
  TipoPantalla,
  UiAccion,
  UiBoton,
  UiColumna,
  UiCuerpo,
  UiFiltro,
  UiMenu,
  UiPantalla,
} from '../../dynamic-ui/models/dynamic-ui.models';

/** Recursos CRUD expuestos por `/v1/ui/admin`. */
export type UiRecursoAdmin =
  | 'pantallas'
  | 'acciones'
  | 'botones'
  | 'filtros'
  | 'cuerpos'
  | 'columnas'
  | 'iconos';

/** Ruta relativa (sin `/v1`) usada por el flujo 428 y por el servicio. */
export const RUTA_ADMIN: Record<UiRecursoAdmin, string> = {
  pantallas: 'ui/admin/pantallas',
  acciones: 'ui/admin/acciones',
  botones: 'ui/admin/botones',
  filtros: 'ui/admin/filtros',
  cuerpos: 'ui/admin/cuerpos',
  columnas: 'ui/admin/columnas',
  iconos: 'ui/admin/iconos',
};

/** Pantalla administrable (misma forma que la resuelta en runtime). */
export type UiPantallaAdmin = UiPantalla;

/** Cuerpo administrable con sus columnas ya cargadas. */
export interface UiCuerpoAdmin extends UiCuerpo {
  columnas: UiColumna[];
}

/** Registro de la whitelist de íconos (`ui.UiIconoPermitido`). */
export interface UiIconoPermitido {
  nombre: string;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

/** Fila de `auth.BitacoraAutorizacion` expuesta por `/ui/admin/bitacora`. */
export interface UiBitacoraRegistro {
  id: string;
  entidad: string;
  registroId: string;
  accion: string;
  versionAnterior: string | null;
  versionNueva: string | null;
  usuarioId: string | null;
  created_at: string;
}

/** Permiso del catálogo, usado en selectores de `permisoId`. */
export interface UiPermisoAdmin {
  id: string;
  codigo: string;
  modulo: string;
  accion: string;
  descripcion?: string | null;
  activo: boolean;
  requires_auth?: boolean;
}

/** Menú administrable (`auth.Menu`). La jerarquía y el orden son de solo lectura. */
export interface UiMenuAdmin extends UiMenu {
  /** Orden estructural (solo lectura: no está en el DTO de menús). */
  orden?: number;
  descripcion: string | null;
  pathApp: string | null;
  color: string | null;
  principal: boolean;
  activo: boolean;
}

/** Recursos editables desde el constructor (incluye menús de `auth`). */
export type UiRecursoEditable = UiRecursoAdmin | 'menus';

/** Evento de guardado emitido por cada editor hacia la página. */
export interface SolicitudGuardado {
  recurso: UiRecursoEditable;
  /** Ausente = creación (POST). */
  id?: string;
  dto: Record<string, unknown>;
}

/** Evento de eliminación (soft-delete) emitido por cada editor. */
export interface SolicitudEliminacion {
  recurso: UiRecursoEditable;
  id: string;
}

/** Nodo del árbol de navegación (menú + pantalla asociada). */
export interface BuilderNodoArbol {
  menu: UiMenuAdmin;
  pantalla: UiPantallaAdmin | null;
  hijos: BuilderNodoArbol[];
}

export const PERMISOS_BUILDER = {
  leer: 'UI_CONFIG_LEER',
  crear: 'UI_CONFIG_CREAR',
  editar: 'UI_CONFIG_EDITAR',
  eliminar: 'UI_CONFIG_ELIMINAR',
} as const;

export const TIPOS_PANTALLA_UI: TipoPantalla[] = ['GENERICA', 'ESPECIAL'];

export const LAYOUTS_PANTALLA_UI = [
  'CRUD_ESTANDAR',
  'DOS_PANELES',
  'SOLO_LECTURA',
  'FORMULARIO',
  'PESTANAS',
  'PERSONALIZADO',
] as const;

export const TIPOS_ACCION_UI: UiAccion['tipo'][] = [
  'ABRIR_MODAL',
  'NAVEGAR',
  'DESCARGAR',
  'CAMBIAR_CUERPO',
  'EJECUTAR_ENDPOINT',
  'ALTERNAR_ESTADO',
  'CONFIRMAR_ELIMINACION',
];

export const VARIANTES_BOTON_UI: UiBoton['variante'][] = [
  'PRIMARY',
  'SECONDARY',
  'ACCENT',
  'GOLD',
  'DANGER',
  'GHOST',
];

export const AMBITOS_BOTON_UI: UiBoton['ambito'][] = ['CABECERA', 'FILA', 'MODAL'];

export const TIPOS_CONTROL_UI: UiFiltro['tipoControl'][] = [
  'SELECT',
  'SELECT_MULTIPLE',
  'TEXTO',
  'NUMERO',
  'BOOLEAN',
  'FECHA',
  'RANGO_FECHA',
];

export const OPERADORES_FILTRO_UI: UiFiltro['operador'][] = [
  'EQ',
  'LIKE',
  'IN',
  'BETWEEN',
  'GTE',
  'LTE',
  'BOOLEAN',
];

export const FUENTES_FILTRO_UI: UiFiltro['fuenteTipo'][] = [
  'CATALOGO',
  'MODULO',
  'FUNCIONALIDAD',
  'ENDPOINT',
  'DEPENDIENTE',
];

export const ORIGENES_COLUMNA_UI: UiColumna['origen'][] = [
  'INDICE',
  'CAMPO',
  'LOOKUP',
  'ACCIONES',
];

export const TIPOS_DATO_UI: UiColumna['tipoDato'][] = [
  'TEXTO',
  'NUMERO',
  'MONEDA',
  'FECHA',
  'BOOLEAN_SWITCH',
  'BADGE',
  'CODIGO',
  'ICONO',
];

export const ALINEACIONES_UI: UiColumna['alineacion'][] = ['IZQ', 'CENTRO', 'DER'];

export const METODOS_HTTP_UI = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** Valores por defecto de un borrador de cada entidad. */
export const BORRADOR_PANTALLA: UiPantallaAdmin = {
  id: '',
  codigo: '',
  menuId: null,
  tipo: 'GENERICA',
  layout: 'CRUD_ESTANDAR',
  componenteCodigo: null,
  tituloOverride: null,
  iconoOverride: null,
  mostrarBreadcrumb: true,
  mostrarEncabezado: true,
  mostrarFiltros: true,
  orden: 0,
  visible: true,
  activo: true,
};

export const BORRADOR_MENU: UiMenuAdmin = {
  id: '',
  label: '',
  pathWeb: '',
  icono: 'layout-dashboard',
  parentMenuId: null,
  descripcion: '',
  pathApp: '',
  color: 'black',
  principal: true,
  activo: true,
};

/** Texto legible de una acción de la bitácora. */
export function etiquetaAccionBitacora(accion: string): string {
  switch (accion) {
    case 'INSERT':
      return 'Creación';
    case 'UPDATE':
      return 'Actualización';
    case 'SOFT_DELETE':
      return 'Eliminación';
    default:
      return accion;
  }
}

