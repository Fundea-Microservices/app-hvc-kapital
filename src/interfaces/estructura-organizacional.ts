import type { CatalogoOpcionDto } from './catalogos';

/** Código del catálogo maestro TIPO_LINEA que dibuja la arista discontinua. */
export const TIPO_LINEA_PUNTEADA = 'PUNTEADA';

/** Código del catálogo maestro NIVEL_JERARQUICO raíz (orden 1). */
export const NIVEL_DIRECTIVO = 'DIRECTIVO';

/** Código del catálogo maestro NIVEL_JERARQUICO que prohíbe TIPO_LINEA = PUNTEADA. */
export const NIVEL_OPERATIVO = 'OPERATIVO';

/** Códigos de los catálogos maestros que alimentan este módulo. */
export type CodigoCatalogoEstructura = 'AREA_UNIDAD' | 'NIVEL_JERARQUICO' | 'TIPO_LINEA';

/** Puesto organizacional tal como lo devuelve el API (listado / detalle). */
export interface PuestoOrganizacionalDto {
  id: string;
  codigo: string;
  nombre: string;
  areaId: string;
  nivelJerarquicoId: string;
  tipoLineaId: string;
  puestoSuperiorId: string | null;
  puestoSuplenteId: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  area?: CatalogoOpcionDto | null;
  nivelJerarquico?: CatalogoOpcionDto | null;
  tipoLinea?: CatalogoOpcionDto | null;
  puestoSuperior?: PuestoOrganizacionalDto | null;
  puestoSuplente?: PuestoOrganizacionalDto | null;
}

/** Opción de catálogo reducida que incluye cada nodo del organigrama. */
export interface OpcionOrganigramaDto {
  id?: string;
  codigo: string;
  nombre: string;
  orden: number;
  activo?: boolean;
}

/** Suplente reducido que incluye cada nodo del organigrama. */
export interface SuplenteOrganigramaDto {
  id: string;
  codigo: string;
  nombre: string;
  activo: boolean;
}

/** Nodo del árbol que devuelve GET /estructura-organizacional/organigrama. */
export interface OrganigramaNodoDto {
  id: string;
  codigo: string;
  nombre: string;
  area: OpcionOrganigramaDto | null;
  nivelJerarquico: OpcionOrganigramaDto | null;
  tipoLinea: OpcionOrganigramaDto | null;
  puestoSuperiorId: string | null;
  puestoSuplente: SuplenteOrganigramaDto | null;
  activo: boolean;
  /** true solo cuando coincide con el texto de `busqueda` enviado al API. */
  coincide: boolean;
  hijos: OrganigramaNodoDto[];
}

export interface OrganigramaDataDto {
  total: number;
  arbol: OrganigramaNodoDto[];
}

/** DTO estricto de POST /estructura-organizacional (forbidNonWhitelisted). */
export interface CrearPuestoOrganizacionalRequest {
  codigo: string;
  nombre: string;
  areaId: string;
  nivelJerarquicoId: string;
  tipoLineaId: string;
  puestoSuperiorId?: string | null;
  puestoSuplenteId?: string | null;
  activo?: boolean;
}

export type ActualizarPuestoOrganizacionalRequest =
  Partial<CrearPuestoOrganizacionalRequest>;

/** Body de PATCH /:id/opciones (al menos un campo). */
export interface ActualizarOpcionesPuestoRequest {
  activo?: boolean;
  puestoSuplenteId?: string | null;
}

export interface ListarPuestosQuery {
  page?: number;
  limit?: number;
  busqueda?: string;
  todos?: boolean;
  areaId?: string;
  nivelJerarquicoId?: string;
  tipoLineaId?: string;
  activo?: boolean;
  incluirInactivos?: boolean;
}

export interface OrganigramaQuery {
  incluirInactivos?: boolean;
  busqueda?: string;
}

/** Campos del formulario que pueden marcarse cuando el backend devuelve ORG-ERR-*. */
export type CampoFormularioPuesto =
  | 'codigo'
  | 'nombre'
  | 'areaId'
  | 'nivelJerarquicoId'
  | 'tipoLineaId'
  | 'puestoSuperiorId'
  | 'puestoSuplenteId';
