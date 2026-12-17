// ============================================================================
// FRONTEND DINÁMICO · Contratos del backend (`/v1/ui`)
// Guía: docs/GUIA-ENDPOINTS-UI-DINAMICO.md
// ============================================================================

import { ApiResponse } from '../../../../interfaces/api-response';

/** Tipos de pantalla definidos por el backend. */
export type TipoPantalla = 'GENERICA' | 'ESPECIAL';

/** Layouts soportados por el esqueleto. */
export type LayoutPantalla =
  | 'CRUD_ESTANDAR'
  | 'DOS_PANELES'
  | 'SOLO_LECTURA'
  | 'FORMULARIO'
  | 'PESTANAS'
  | 'PERSONALIZADO';

export type TipoAccion =
  | 'ABRIR_MODAL'
  | 'NAVEGAR'
  | 'DESCARGAR'
  | 'CAMBIAR_CUERPO'
  | 'EJECUTAR_ENDPOINT'
  | 'ALTERNAR_ESTADO'
  | 'CONFIRMAR_ELIMINACION';

export type MetodoHttp = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type EjecucionAccion = 'CLIENTE' | 'SERVIDOR';

export type VarianteBoton =
  | 'PRIMARY'
  | 'SECONDARY'
  | 'ACCENT'
  | 'GOLD'
  | 'DANGER'
  | 'GHOST';

export type AmbitoBoton = 'CABECERA' | 'FILA' | 'MODAL';

export type TipoControlFiltro =
  | 'SELECT'
  | 'SELECT_MULTIPLE'
  | 'TEXTO'
  | 'NUMERO'
  | 'BOOLEAN'
  | 'FECHA'
  | 'RANGO_FECHA';

export type OperadorFiltro =
  | 'EQ'
  | 'LIKE'
  | 'IN'
  | 'BETWEEN'
  | 'GTE'
  | 'LTE'
  | 'BOOLEAN';

export type FuenteFiltro =
  | 'CATALOGO'
  | 'MODULO'
  | 'FUNCIONALIDAD'
  | 'ENDPOINT'
  | 'DEPENDIENTE';

export type TipoCuerpo = 'TABLA' | 'COMPONENTE';

export type OrigenColumna = 'INDICE' | 'CAMPO' | 'LOOKUP' | 'ACCIONES';

export type TipoDatoColumna =
  | 'TEXTO'
  | 'NUMERO'
  | 'MONEDA'
  | 'FECHA'
  | 'BOOLEAN_SWITCH'
  | 'BADGE'
  | 'CODIGO'
  | 'ICONO';

/** Menú/submenú resuelto (auth.Menu). */
export interface UiMenu {
  id: string;
  label: string;
  pathWeb: string | null;
  icono: string;
  parentMenuId: string | null;
}

/** Elemento del breadcrumb, ordenado raíz → hoja. */
export interface UiBreadcrumbItem {
  id: string;
  label: string;
  pathWeb: string | null;
  icono: string;
  orden: number;
}

/** Pantalla configurada (ui.UiPantalla). */
export interface UiPantalla {
  id: string;
  codigo: string;
  menuId: string | null;
  tipo: TipoPantalla;
  layout: LayoutPantalla;
  componenteCodigo: string | null;
  tituloOverride: string | null;
  iconoOverride: string | null;
  mostrarBreadcrumb: boolean;
  mostrarEncabezado: boolean;
  mostrarFiltros: boolean;
  orden: number;
  visible: boolean;
  activo: boolean;
  /** Versión optimista de la fila (solo administración). */
  version?: number;
}

/** Acción configurada (ui.UiAccion). */
export interface UiAccion {
  id: string;
  codigo: string;
  descripcion: string | null;
  tipo: TipoAccion;
  ejecucion: EjecucionAccion;
  manejadorCodigo: string | null;
  endpoint: string | null;
  metodoHttp: MetodoHttp | null;
  parametrosJson: string | null;
  requiereConfirmacion: boolean;
  confirmacionTitulo: string | null;
  confirmacionTexto: string | null;
  activo: boolean;
}

/** Campo de permiso que el backend anexa cuando el elemento está protegido. */
export interface ConPermisoCodigo {
  permisoCodigo?: string;
}

/** Botón configurado (ui.UiBoton). */
export interface UiBoton extends ConPermisoCodigo {
  id: string;
  pantallaId: string;
  /** Cuerpo/pestaña al que pertenece. Null = global de la pantalla. */
  cuerpoId?: string | null;
  codigo: string;
  etiqueta: string;
  icono: string | null;
  variante: VarianteBoton;
  ambito: AmbitoBoton;
  orden: number;
  accionId: string;
  permisoId: string | null;
  tooltip: string | null;
  visibleSiCampo: string | null;
  visibleSiOperador: 'EQ' | 'NEQ' | 'IN' | 'TRUE' | 'FALSE' | null;
  visibleSiValor: string | null;
  soloEscritorio: boolean;
  visible: boolean;
  activo: boolean;
}

/** Filtro configurado (ui.UiFiltro). */
export interface UiFiltro extends ConPermisoCodigo {
  id: string;
  pantallaId: string;
  /** Cuerpo/pestaña al que pertenece. Null = global de la pantalla. */
  cuerpoId?: string | null;
  codigo: string;
  etiqueta: string;
  tipoControl: TipoControlFiltro;
  campoQuery: string;
  operador: OperadorFiltro;
  orden: number;
  anchoPx: number | null;
  placeholder: string | null;
  fuenteTipo: FuenteFiltro;
  fuenteRef: string | null;
  fuenteValorCampo: string | null;
  fuenteTextoCampo: string | null;
  valorPorDefecto: string | null;
  dependerDeFiltroId: string | null;
  limpiarSiNoCoincide: boolean;
  visible: boolean;
  activo: boolean;
}

/** Columna de tabla (ui.UiTablaColumna). */
export interface UiColumna extends ConPermisoCodigo {
  id: string;
  cuerpoId: string;
  codigo: string;
  etiqueta: string;
  origen: OrigenColumna;
  campoCodigo: string | null;
  lookupRef: string | null;
  tipoDato: TipoDatoColumna;
  alineacion: 'IZQ' | 'CENTRO' | 'DER';
  anchoPx: number | null;
  formateadorCodigo: string | null;
  visible: boolean;
  permisoId: string | null;
  orden: number;
  activo: boolean;
}

/** Cuerpo de pantalla (ui.UiCuerpo). Una pantalla admite varios cuerpos. */
export interface UiCuerpo extends ConPermisoCodigo {
  id: string;
  pantallaId: string;
  codigo: string;
  titulo: string | null;
  tipo: TipoCuerpo;
  componenteCodigo: string | null;
  endpointDatos: string | null;
  metodoDatos: MetodoHttp | null;
  paginado: boolean;
  campoIdFila: string | null;
  campoTotal: string | null;
  ordenPorDefecto: string | null;
  paramsFijosJson: string | null;
  permisoId: string | null;
  orden: number;
  esPredeterminado: boolean;
  visible: boolean;
  activo: boolean;
  columnas: UiColumna[];
}

/**
 * Payload de `GET /v1/ui/pantallas/por-codigo/:codigo` y
 * `GET /v1/ui/pantallas/por-menu/:menuId`.
 *
 * Los elementos cuyo permiso no tiene el usuario ya fueron excluidos por el
 * backend; el cliente no debe re-filtrar por `permisoCodigo`.
 */
/** Catálogo de apoyo para resolver columnas LOOKUP (bloque `lookups`). */
export interface UiLookupConfig {
  endpoint: string;
  valor: string;
  texto: string;
}

export interface UiConfigResuelta {
  version: number;
  actualizadoEn: string | null;
  pantalla: UiPantalla;
  menu: UiMenu | null;
  breadcrumb: UiBreadcrumbItem[];
  acciones: UiAccion[];
  botones: UiBoton[];
  filtros: UiFiltro[];
  cuerpos: UiCuerpo[];
  /** Catálogos de apoyo opcionales declarados por el backend (§6.3). */
  lookups?: Record<string, UiLookupConfig>;
}

/** Respuesta de `GET /v1/ui/version`. */
export interface UiVersion {
  version: number;
  updated_at: string;
}

/** Fila genérica devuelta por `endpointDatos`. */
export type UiFila = Record<string, unknown>;

/** Opción de un control de filtro. */
export interface UiOpcionFiltro {
  valor: string;
  texto: string;
}

/** Estado de paginación por cuerpo. */
export interface UiEstadoCuerpo {
  filas: UiFila[];
  total: number;
  pagina: number;
  limite: number;
  cargando: boolean;
  error: string | null;
}

/** Evento emitido por el shell al ejecutar o delegar una acción. */
export interface UiEventoAccion {
  accion: UiAccion;
  fila?: UiFila;
  cuerpo?: UiCuerpo;
}

/** Contexto que recibe un manejador de cliente registrado (`manejadorCodigo`). */
export interface UiContextoAccionCliente {
  accion: UiAccion;
  fila?: UiFila;
  cuerpo?: UiCuerpo;
  pantalla: UiPantalla | null;
  filtros: Record<string, unknown>;
  /** `parametrosJson` de la acción con placeholders `{{fila.x}}`/`{{filtros.x}}` resueltos. */
  parametros: Record<string, unknown>;
  abrirModal: (codigo: string, opciones?: UiOpcionesModal) => void;
  recargar: () => void;
}

/** Contexto que recibe un modal registrado al construirse sus inputs. */
export interface UiContextoModal {
  accion: UiAccion | null;
  fila?: UiFila;
  cuerpo?: UiCuerpo;
  pantalla: UiPantalla | null;
  filtros: Record<string, unknown>;
  parametros: Record<string, unknown>;
  datos?: Record<string, unknown>;
}

/** Opciones para abrir un modal desde un manejador o acción de cliente. */
export interface UiOpcionesModal {
  titulo?: string;
  fila?: UiFila;
  cuerpo?: UiCuerpo;
  datos?: Record<string, unknown>;
}

/** Solicitud de apertura de un modal del shell dinámico. */
export interface UiSolicitudModal {
  codigo: string;
  titulo?: string;
  contexto: UiContextoModal;
}

/** Evento emitido por el host cuando el modal registrado emite `save`. */
export interface UiEventoGuardarModal {
  valor: unknown;
  solicitud: UiSolicitudModal;
}

/** Respuesta estándar del backend. */
export type UiApiResponse<T> = ApiResponse<T>;
