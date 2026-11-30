// ============================================================================
// CATÁLOGOS MAESTROS · Contratos del backend (v1)
// Guía: docs/GUIA-INTEGRACION-CATALOGOS-MAESTROS-WEB.md
// ============================================================================

/** Módulo resumido que llega anidado en la funcionalidad del catálogo. */
export interface CatalogoModuloResumenDto {
  id: string;
  codigo: string;
  nombre: string;
  orden: number;
  activo: boolean;
}

/** Funcionalidad resumida que llega anidada en el catálogo. */
export interface CatalogoFuncionalidadResumenDto {
  id: string;
  moduloId: string;
  codigo: string;
  nombre: string;
  orden: number;
  activo: boolean;
  modulo?: CatalogoModuloResumenDto;
}

/** Catálogo maestro jerárquico (config.Catalogo). */
export interface CatalogoDto {
  id: string;
  funcionalidadId: string;
  /** null = catálogo raíz. */
  catalogoPadreId: string | null;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  funcionalidad?: CatalogoFuncionalidadResumenDto;
  catalogoPadre?: CatalogoDto | null;
}

/** Opción (valor) de un catálogo (config.CatalogoOpciones). */
export interface CatalogoOpcionDto {
  id: string;
  catalogoId: string;
  /** null = catálogo raíz. En catálogo hijo es obligatorio. */
  opcionPadreId: string | null;
  codigo: string;
  nombre: string;
  orden: number;
  porDefecto: boolean;
  activo: boolean;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  opcionPadre?: CatalogoOpcionDto | null;
}

/** Campos aceptados por POST /catalogos. */
export interface CreateCatalogoRequest {
  funcionalidadId: string;
  catalogoPadreId?: string | null;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
}

export type UpdateCatalogoRequest = Partial<CreateCatalogoRequest>;

/** Campos aceptados por POST /catalogos/:catalogoId/opciones. */
export interface CreateCatalogoOpcionRequest {
  opcionPadreId?: string | null;
  codigo: string;
  nombre: string;
  orden?: number;
  porDefecto?: boolean;
  activo?: boolean;
}

export type UpdateCatalogoOpcionRequest = Partial<CreateCatalogoOpcionRequest>;

/** Query de GET /catalogos. */
export interface CatalogoQuery {
  page?: number;
  limit?: number;
  busqueda?: string;
  activo?: boolean;
  funcionalidadId?: string;
  moduloId?: string;
  catalogoPadreId?: string;
  raiz?: boolean;
  todos?: boolean;
}

/** Query de GET /catalogos/:catalogoId/opciones y /catalogos/codigo/:codigo/opciones. */
export interface CatalogoOpcionQuery {
  page?: number;
  limit?: number;
  busqueda?: string;
  activo?: boolean;
  opcionPadreId?: string;
  incluirOpcionId?: string;
  todos?: boolean;
}

/** data de GET /catalogos/codigo/:codigo/opciones. */
export interface OpcionesPorCodigoData {
  catalogo: CatalogoDto;
  opciones: CatalogoOpcionDto[];
}

/** Códigos usados por Configuración General. */
export type CodigoCatalogoConfig = 'CASA_CENTRAL' | 'PAIS' | 'MONEDA';

/** Códigos de error de negocio del módulo de catálogos. */
export const CATALOGO_ERROR_CODES = {
  CODIGO_DUPLICADO: 'CAT-ERR-01',
  JERARQUIA_CATALOGO: 'CAT-ERR-02',
  JERARQUIA_OPCION: 'CAT-ERR-03',
  DEPENDENCIAS: 'CAT-ERR-04',
  CAMBIO_PADRE_CON_OPCIONES: 'CAT-ERR-05',
  NO_ENCONTRADO: 'CAT-ERR-06',
} as const;
