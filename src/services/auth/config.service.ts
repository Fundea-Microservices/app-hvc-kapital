import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpService } from '../HttpService';
import { ApiResponse } from '../../interfaces/api-response';
import { firstValueFrom } from 'rxjs';
import { IConfig, TipoConfiguracion } from '../../interfaces/auth';
import { ToastrService } from 'ngx-toastr';

export interface GetConfigsParams {
  page?: number;
  limit?: number;
  busqueda?: string;
  activo?: boolean;
  /** Filtra por módulo de configuración (query param del backend). */
  moduloId?: string;
  /** Filtra por funcionalidad de configuración (query param del backend). */
  funcionalidadId?: string;
  all?: boolean;
}

// Tipos de respuesta
export type ConfigResponse = ApiResponse<IConfig>;
export type ConfigListResponse = ApiResponse<IConfig[]>;

@Injectable({ providedIn: 'root' })
export class ConfigService extends HttpService {
  private readonly endpoints = {
    configs: '/auth/config',
  };

  constructor(http: HttpClient, private toastr: ToastrService) {
    super(http);
  }

  async getConfigs({ page = 1, limit = 10, busqueda = '', activo, moduloId, funcionalidadId, all = false }: GetConfigsParams = {}): Promise<ConfigListResponse | null> {
    try {
      const params: any = { page, limit, busqueda };
      if (all) params['todos'] = true;
      if (activo !== undefined) params['activo'] = activo;
      if (moduloId) params['moduloId'] = moduloId;
      if (funcionalidadId) params['funcionalidadId'] = funcionalidadId;

      const resp = await firstValueFrom(this.get<ConfigListResponse>(`${this.endpoints.configs}`, params));
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      console.log('🚀 ~ ConfigService ~ getConfigs ~ error:', error);
      this.toastr.error(error?.error?.message || 'Error al obtener configuraciones', 'Error');
      return null;
    }
  }

  async getConfig(configId: string): Promise<ConfigResponse | null> {
    try {
      const resp = await firstValueFrom(this.get<ConfigResponse>(`${this.endpoints.configs}/${configId}`));
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      console.log('🚀 ~ ConfigService ~ getConfig ~ error:', error);
      this.toastr.error(error?.error?.message || 'Error al obtener configuración', 'Error');
      return null;
    }
  }

  /** POST /auth/config — `funcionalidadId` es obligatorio y debe ser una funcionalidad activa. */
  async createConfig(payload: Omit<IConfig, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>): Promise<ConfigResponse | null> {
    try {
      const { llave, tipo, valor, descripcion, activo, funcionalidadId } = payload;
      const body = { llave, tipo, valor, descripcion, activo, funcionalidadId };
      const resp = await firstValueFrom(this.post<ConfigResponse>(`${this.endpoints.configs}`, body));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      console.log('🚀 ~ ConfigService ~ createConfig ~ error:', error);
      this.toastr.error(error?.error?.message || 'Error al crear configuración', 'Error');
      return null;
    }
  }

  /**
   * PATCH /auth/config/:id — edición parcial.
   * `funcionalidadId` se envía solo cuando la funcionalidad cambia (el backend rechaza
   * asignar una funcionalidad inactiva).
   */
  async updateConfig(configId: string, payload: Partial<Omit<IConfig, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>>): Promise<ConfigResponse | null> {
    try {
      const body: Record<string, any> = {};
      const campos = ['llave', 'tipo', 'valor', 'descripcion', 'activo'] as const;
      const origen = payload as Record<string, any>;
      for (const campo of campos) {
        if (origen[campo] !== undefined) body[campo] = origen[campo];
      }
      if (payload.funcionalidadId) body['funcionalidadId'] = payload.funcionalidadId;

      const resp = await firstValueFrom(this.patch<ConfigResponse>(`${this.endpoints.configs}/${configId}`, body));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      console.log('🚀 ~ ConfigService ~ updateConfig ~ error:', error);
      this.toastr.error(error?.error?.message || 'Error al actualizar configuración', 'Error');
      return null;
    }
  }

  async deleteConfig(configId: string): Promise<ConfigResponse | null> {
    try {
      const resp = await firstValueFrom(this.delete<ConfigResponse>(`${this.endpoints.configs}/${configId}`));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      console.log('🚀 ~ ConfigService ~ deleteConfig ~ error:', error);
      this.toastr.error(error?.error?.message || 'Error al eliminar configuración', 'Error');
      return null;
    }
  }

  async getConfigPorLlave(llave: string): Promise<ConfigResponse | null> {
    try {
      const resp = await firstValueFrom(this.get<ConfigResponse>(`${this.endpoints.configs}/por-llave/${llave}`));
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      console.log('🚀 ~ ConfigService ~ getConfig ~ error:', error);
      this.toastr.error(error?.error?.message || 'Error al obtener configuración', 'Error');
      return null;
    }
  }
}

export type { IConfig, TipoConfiguracion };
