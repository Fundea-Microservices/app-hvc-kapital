import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { HttpService } from '../HttpService';
import { ApiResponse } from '../../interfaces/api-response';
import {
  CatalogoDto,
  CatalogoOpcionDto,
  CatalogoOpcionQuery,
  CatalogoQuery,
  CreateCatalogoOpcionRequest,
  CreateCatalogoRequest,
  OpcionesPorCodigoData,
  UpdateCatalogoOpcionRequest,
  UpdateCatalogoRequest,
} from '../../interfaces/catalogos';

export type CatalogoResponse = ApiResponse<CatalogoDto>;
export type CatalogoListResponse = ApiResponse<CatalogoDto[]>;
export type CatalogoOpcionResponse = ApiResponse<CatalogoOpcionDto>;
export type CatalogoOpcionListResponse = ApiResponse<CatalogoOpcionDto[]>;
export type OpcionesPorCodigoResponse = ApiResponse<OpcionesPorCodigoData>;

/**
 * Catálogos maestros jerárquicos (`/catalogos`) y sus opciones
 * (`/catalogos/:catalogoId/opciones`).
 *
 * Las lecturas alimentan los selectores de Configuración General
 * (`CASA_CENTRAL`, `PAIS`, `MONEDA`). Las escrituras exigen `CATALOGO_*` y rol
 * administrador; no emiten 428.
 */
@Injectable({ providedIn: 'root' })
export class CatalogoService extends HttpService {
  private readonly base = '/catalogos';

  constructor(http: HttpClient, private toastr: ToastrService) {
    super(http);
  }

  async getCatalogos(params: CatalogoQuery = {}): Promise<CatalogoListResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<CatalogoListResponse>(this.base, this.toParams(params))
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener los catálogos');
      return null;
    }
  }

  async getCatalogo(id: string): Promise<CatalogoResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<CatalogoResponse>(`${this.base}/${id}`)
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener el catálogo');
      return null;
    }
  }

  async createCatalogo(payload: CreateCatalogoRequest): Promise<CatalogoResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.post<CatalogoResponse>(this.base, payload)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Catálogo creado', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al crear el catálogo');
      return null;
    }
  }

  async updateCatalogo(id: string, payload: UpdateCatalogoRequest): Promise<CatalogoResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.patch<CatalogoResponse>(`${this.base}/${id}`, payload)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Catálogo actualizado', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al actualizar el catálogo');
      return null;
    }
  }

  async deleteCatalogo(id: string): Promise<CatalogoResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.delete<CatalogoResponse>(`${this.base}/${id}`)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Catálogo eliminado', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al eliminar el catálogo');
      return null;
    }
  }

  async getOpciones(
    catalogoId: string,
    params: CatalogoOpcionQuery = {}
  ): Promise<CatalogoOpcionListResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<CatalogoOpcionListResponse>(
          `${this.base}/${catalogoId}/opciones`,
          this.toParams(params)
        )
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener las opciones del catálogo');
      return null;
    }
  }

  /** Atajo para selectores: catálogo + solo sus opciones activas. */
  async getOpcionesPorCodigo(
    codigo: string,
    params: CatalogoOpcionQuery = {}
  ): Promise<OpcionesPorCodigoResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<OpcionesPorCodigoResponse>(
          `${this.base}/codigo/${codigo}/opciones`,
          this.toParams(params)
        )
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(
        error,
        `Error al obtener las opciones del catálogo ${codigo}`
      );
      return null;
    }
  }

  async createOpcion(
    catalogoId: string,
    payload: CreateCatalogoOpcionRequest
  ): Promise<CatalogoOpcionResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.post<CatalogoOpcionResponse>(
          `${this.base}/${catalogoId}/opciones`,
          payload
        )
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Opción creada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al crear la opción');
      return null;
    }
  }

  async updateOpcion(
    catalogoId: string,
    opcionId: string,
    payload: UpdateCatalogoOpcionRequest
  ): Promise<CatalogoOpcionResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.patch<CatalogoOpcionResponse>(
          `${this.base}/${catalogoId}/opciones/${opcionId}`,
          payload
        )
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Opción actualizada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al actualizar la opción');
      return null;
    }
  }

  async deleteOpcion(
    catalogoId: string,
    opcionId: string
  ): Promise<CatalogoOpcionResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.delete<CatalogoOpcionResponse>(
          `${this.base}/${catalogoId}/opciones/${opcionId}`
        )
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Opción eliminada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al eliminar la opción');
      return null;
    }
  }

  private toParams(params: CatalogoQuery | CatalogoOpcionQuery): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [clave, valor] of Object.entries(params)) {
      if (valor === undefined || valor === null || valor === '') continue;
      result[clave] = valor;
    }
    return result;
  }

  private showError(error: any, fallback: string): void {
    console.log('🚀 ~ CatalogoService ~ error:', error);
    const raw = error?.error?.message;
    const message = Array.isArray(raw) ? raw.join('\n') : raw || fallback;
    this.toastr.error(message, 'Error');
  }
}
