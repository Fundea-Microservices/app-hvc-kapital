import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiMetadata, ApiResponse } from '../../../../interfaces/api-response';
import { HttpService } from '../../../../services/HttpService';
import { UiAccion, UiBoton, UiFiltro } from '../../dynamic-ui/models/dynamic-ui.models';
import {
  RUTA_ADMIN,
  UiBitacoraRegistro,
  UiCuerpoAdmin,
  UiIconoPermitido,
  UiMenuAdmin,
  UiPantallaAdmin,
  UiPermisoAdmin,
  UiRecursoAdmin,
} from '../models/ui-builder.models';

interface Listado<T> {
  data: T[];
  metadata: ApiMetadata | null;
}

/** Ruta relativa del guardado transaccional (sin `/v1`). */
export const RUTA_MODULOS = 'ui/admin/modulos';

export interface UiModuloGuardado {
  menu: UiMenuAdmin | null;
  pantalla: UiPantallaAdmin;
  acciones: UiAccion[];
  botones: UiBoton[];
  filtros: UiFiltro[];
  cuerpos: UiCuerpoAdmin[];
}

export interface ResultadoModulo {
  data: UiModuloGuardado;
  /** `ui.UiVersionConfig` posterior al commit. */
  configVersion: number;
}

/**
 * CRUD de configuración del frontend dinámico.
 *
 * No muestra toasts ni resuelve el flujo 428: propaga el error HTTP tal cual
 * para que la página del constructor decida (modal de autorización o mensaje).
 * Las rutas son relativas a `environment.apiPath` y sin `/v1`, que es el
 * formato que exige `POST /auth/usuarios/ejecutar-con-autorizacion`.
 */
@Injectable({ providedIn: 'root' })
export class UiBuilderService extends HttpService {
  constructor() {
    super(inject(HttpClient));
  }

  // ── CRUD genérico de `/ui/admin` ──────────────────────────────────────────

  /** GET /ui/admin/:recurso (por defecto `todos=true`). */
  async listar<T>(
    recurso: UiRecursoAdmin,
    params: Record<string, unknown> = { todos: true }
  ): Promise<Listado<T>> {
    const resp = await firstValueFrom(
      this.get<ApiResponse<T[]>>(`/${RUTA_ADMIN[recurso]}`, params)
    );

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'No fue posible listar la configuración.');
    }

    return {
      data: resp.body.data ?? [],
      metadata: resp.body.metadata ?? null,
    };
  }

  /** POST /ui/admin/:recurso */
  crear<T>(recurso: UiRecursoAdmin, dto: Record<string, unknown>) {
    return this.enviar<T>('POST', recurso, dto);
  }

  /** PATCH /ui/admin/:recurso/:id */
  actualizar<T>(recurso: UiRecursoAdmin, id: string, dto: Record<string, unknown>) {
    return this.enviar<T>('PATCH', recurso, dto, id);
  }

  /** DELETE /ui/admin/:recurso/:id (soft-delete salvo íconos). */
  eliminar<T>(recurso: UiRecursoAdmin, id: string) {
    return this.enviar<T>('DELETE', recurso, undefined, id);
  }

  /**
   * Envía la escritura y devuelve `data`.
   * Para íconos el identificador de ruta es el `nombre`, no un UUID.
   */
  private async enviar<T>(
    metodo: 'POST' | 'PATCH' | 'DELETE',
    recurso: UiRecursoAdmin,
    dto?: Record<string, unknown>,
    id?: string
  ): Promise<T> {
    const url = id ? `/${RUTA_ADMIN[recurso]}/${encodeURIComponent(id)}` : `/${RUTA_ADMIN[recurso]}`;

    const peticion =
      metodo === 'POST'
        ? this.post<ApiResponse<T>>(url, dto ?? {})
        : metodo === 'PATCH'
          ? this.patch<ApiResponse<T>>(url, dto ?? {})
          : this.delete<ApiResponse<T>>(url);

    const resp = await firstValueFrom(peticion);

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'La operación no se completó.');
    }

    return resp.body.data;
  }

  // ── Menús (`auth/menus`) ──────────────────────────────────────────────────

  async listarMenus(): Promise<UiMenuAdmin[]> {
    const resp = await firstValueFrom(
      this.get<ApiResponse<UiMenuAdmin[]>>('/auth/menus', {
        todos: true,
        page: 1,
        limit: 500,
      })
    );

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'No fue posible listar los menús.');
    }

    return resp.body.data ?? [];
  }

  async crearMenu(dto: Record<string, unknown>): Promise<UiMenuAdmin> {
    return this.enviarMenu('POST', dto);
  }

  async actualizarMenu(id: string, dto: Record<string, unknown>): Promise<UiMenuAdmin> {
    return this.enviarMenu('PUT', dto, id);
  }

  async eliminarMenu(id: string): Promise<UiMenuAdmin> {
    return this.enviarMenu('DELETE', undefined, id);
  }

  private async enviarMenu(
    metodo: 'POST' | 'PUT' | 'DELETE',
    dto?: Record<string, unknown>,
    id?: string
  ): Promise<UiMenuAdmin> {
    const url = id ? `/auth/menus/${encodeURIComponent(id)}` : '/auth/menus';

    const peticion =
      metodo === 'POST'
        ? this.post<ApiResponse<UiMenuAdmin>>(url, dto ?? {})
        : metodo === 'PUT'
          ? this.put<ApiResponse<UiMenuAdmin>>(url, dto ?? {})
          : this.delete<ApiResponse<UiMenuAdmin>>(url);

    const resp = await firstValueFrom(peticion);

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'La operación sobre el menú no se completó.');
    }

    return resp.body.data;
  }

  // ── Guardado transaccional del módulo ─────────────────────────────────────

  /** POST /ui/admin/modulos */
  crearModulo(payload: Record<string, unknown>): Promise<ResultadoModulo> {
    return this.enviarModulo('POST', payload);
  }

  /** PUT /ui/admin/modulos/:pantallaId */
  actualizarModulo(
    pantallaId: string,
    payload: Record<string, unknown>
  ): Promise<ResultadoModulo> {
    return this.enviarModulo('PUT', payload, pantallaId);
  }

  /** DELETE /ui/admin/modulos/:pantallaId */
  async eliminarModulo(
    pantallaId: string,
    eliminarMenu = false
  ): Promise<UiModuloGuardado> {
    const url = `/${RUTA_MODULOS}/${encodeURIComponent(pantallaId)}?eliminarMenu=${eliminarMenu}`;
    const resp = await firstValueFrom(this.delete<ApiResponse<UiModuloGuardado>>(url));

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'No fue posible eliminar el módulo.');
    }

    return resp.body.data;
  }

  private async enviarModulo(
    metodo: 'POST' | 'PUT',
    payload: Record<string, unknown>,
    pantallaId?: string
  ): Promise<ResultadoModulo> {
    const url = pantallaId
      ? `/${RUTA_MODULOS}/${encodeURIComponent(pantallaId)}`
      : `/${RUTA_MODULOS}`;

    const peticion =
      metodo === 'POST'
        ? this.post<ApiResponse<UiModuloGuardado>>(url, payload)
        : this.put<ApiResponse<UiModuloGuardado>>(url, payload);

    const resp = await firstValueFrom(peticion);

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'No fue posible guardar el módulo.');
    }

    const metadata = resp.body.metadata as
      | (ApiMetadata & { configVersion?: number })
      | null;

    return {
      data: resp.body.data,
      configVersion: metadata?.configVersion ?? 0,
    };
  }

  // ── Catálogos de apoyo ────────────────────────────────────────────────────

  async listarPermisos(): Promise<UiPermisoAdmin[]> {
    const resp = await firstValueFrom(
      this.get<ApiResponse<UiPermisoAdmin[]>>('/auth/permisos', {
        todos: true,
        page: 1,
        limit: 500,
      })
    );

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'No fue posible listar los permisos.');
    }

    return resp.body.data ?? [];
  }

  async listarIconos(): Promise<UiIconoPermitido[]> {
    const { data } = await this.listar<UiIconoPermitido>('iconos');
    return data;
  }

  async listarBitacora(params: Record<string, unknown> = {}): Promise<UiBitacoraRegistro[]> {
    const resp = await firstValueFrom(
      this.get<ApiResponse<UiBitacoraRegistro[]>>('/ui/admin/bitacora', {
        page: 1,
        limit: 50,
        ...params,
      })
    );

    if (!resp.body?.success) {
      throw new Error(resp.body?.message || 'No fue posible leer la bitácora.');
    }

    return resp.body.data ?? [];
  }
}
