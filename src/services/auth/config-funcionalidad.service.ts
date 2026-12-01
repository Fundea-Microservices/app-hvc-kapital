import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { HttpService } from '../HttpService';
import { ApiResponse } from '../../interfaces/api-response';
import {
  ConfigFuncionalidadPayload,
  IConfigFuncionalidad,
  IConfigFuncionalidadModulo,
  ReorderConfigDto,
} from '../../interfaces/config';

export interface GetConfigFuncionalidadesParams {
  page?: number;
  limit?: number;
  busqueda?: string;
  activo?: boolean;
  moduloId?: string;
  /** true → `todos=true`, ignora paginación. */
  todos?: boolean;
}

export type ConfigFuncionalidadResponse = ApiResponse<IConfigFuncionalidad>;
export type ConfigFuncionalidadListResponse = ApiResponse<IConfigFuncionalidad[]>;
export type ConfigFuncionalidadModuloResponse = ApiResponse<IConfigFuncionalidadModulo>;

/**
 * Catálogo de funcionalidades de configuración (`/config/funcionalidades`).
 * Las escrituras re-lanzan el 428 para que la página abra el modal de PIN.
 */
@Injectable({ providedIn: 'root' })
export class ConfigFuncionalidadService extends HttpService {
  private readonly endpoints = {
    base: '/config/funcionalidades',
  };

  constructor(http: HttpClient, private toastr: ToastrService) {
    super(http);
  }

  async getFuncionalidades(params: GetConfigFuncionalidadesParams = {}): Promise<ConfigFuncionalidadListResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<ConfigFuncionalidadListResponse>(this.endpoints.base, this.toParams(params))
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener las funcionalidades de configuración');
      return null;
    }
  }

  async getFuncionalidad(id: string): Promise<ConfigFuncionalidadResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<ConfigFuncionalidadResponse>(`${this.endpoints.base}/${id}`)
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener la funcionalidad');
      return null;
    }
  }

  async createFuncionalidad(payload: ConfigFuncionalidadPayload): Promise<ConfigFuncionalidadResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.post<ConfigFuncionalidadResponse>(this.endpoints.base, payload)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Funcionalidad creada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.showError(error, 'Error al crear la funcionalidad');
      return null;
    }
  }

  async updateFuncionalidad(id: string, payload: Partial<ConfigFuncionalidadPayload>): Promise<ConfigFuncionalidadResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.patch<ConfigFuncionalidadResponse>(`${this.endpoints.base}/${id}`, payload)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Funcionalidad actualizada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.showError(error, 'Error al actualizar la funcionalidad');
      return null;
    }
  }

  async deleteFuncionalidad(id: string): Promise<ConfigFuncionalidadResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.delete<ConfigFuncionalidadResponse>(`${this.endpoints.base}/${id}`)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Funcionalidad eliminada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.showError(error, 'Error al eliminar la funcionalidad');
      return null;
    }
  }

  /**
   * PATCH /config/funcionalidades/reorder
   * Mueve la funcionalidad dentro de su módulo y desplaza a las hermanas.
   */
  async reorderFuncionalidad(payload: ReorderConfigDto): Promise<ConfigFuncionalidadResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.patch<ConfigFuncionalidadResponse>(`${this.endpoints.base}/reorder`, payload)
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.showError(error, 'Error al reordenar la funcionalidad');
      return null;
    }
  }

  /** GET /config/funcionalidades/:funcionalidadId/modulo */
  async getModuloDeFuncionalidad(funcionalidadId: string): Promise<ConfigFuncionalidadModuloResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<ConfigFuncionalidadModuloResponse>(`${this.endpoints.base}/${funcionalidadId}/modulo`)
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener el módulo de la funcionalidad');
      return null;
    }
  }

  private toParams(params: GetConfigFuncionalidadesParams): Record<string, any> {
    const result: Record<string, any> = {};
    if (params.page !== undefined) result['page'] = params.page;
    if (params.limit !== undefined) result['limit'] = params.limit;
    if (params.busqueda) result['busqueda'] = params.busqueda;
    if (params.activo !== undefined) result['activo'] = params.activo;
    if (params.moduloId) result['moduloId'] = params.moduloId;
    if (params.todos) result['todos'] = true;
    return result;
  }

  private showError(error: any, fallback: string): void {
    console.log('🚀 ~ ConfigFuncionalidadService ~ error:', error);
    const raw = error?.error?.message;
    const message = Array.isArray(raw) ? raw.join('\n') : raw || fallback;
    this.toastr.error(message, 'Error');
  }
}
