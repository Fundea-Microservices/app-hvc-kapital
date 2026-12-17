import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpService } from '../HttpService';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { ApiResponse } from '../../interfaces/api-response';
import { ISede } from '../../interfaces/auth';

type SedeResponse = ApiResponse<ISede>;
type SedeListResponse = ApiResponse<ISede[]>;

@Injectable({ providedIn: 'root' })
export class SedeService extends HttpService {
  private readonly endpoint = '/auth/sedes';

  constructor(http: HttpClient, private toastr: ToastrService) {
    super(http);
  }

  async getSedes({ page = 1, limit = 10, busqueda = '' } = {}): Promise<SedeListResponse | null> {
    try {
      const params: any = { page, limit, busqueda };
      const resp = await firstValueFrom(this.get<SedeListResponse>(this.endpoint, params));
      return resp.body?.success ? resp.body : null;
    } catch (error: any) {
      this.toastr.error(error?.error?.message || 'Error al obtener sedes', 'Error');
      return null;
    }
  }

  async getSede(id: string): Promise<SedeResponse | null> {
    try {
      const resp = await firstValueFrom(this.get<SedeResponse>(`${this.endpoint}/${id}`));
      return resp.body?.success ? resp.body : null;
    } catch (error: any) {
      this.toastr.error(error?.error?.message || 'Error al obtener sede', 'Error');
      return null;
    }
  }

  async createSede(sede: ISede): Promise<SedeResponse | null> {
    try {
      const resp = await firstValueFrom(this.post<SedeResponse>(this.endpoint, this.payload(sede)));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.toastr.error(error?.error?.message || 'Error al crear sede', 'Error');
      return null;
    }
  }

  async updateSede(id: string, sede: ISede): Promise<SedeResponse | null> {
    try {
      const resp = await firstValueFrom(this.put<SedeResponse>(`${this.endpoint}/${id}`, this.payload(sede)));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.toastr.error(error?.error?.message || 'Error al actualizar sede', 'Error');
      return null;
    }
  }

  async deleteSede(id: string): Promise<SedeResponse | null> {
    try {
      const resp = await firstValueFrom(this.delete<SedeResponse>(`${this.endpoint}/${id}`));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;
      this.toastr.error(error?.error?.message || 'Error al eliminar sede', 'Error');
      return null;
    }
  }

  payload(sede: ISede): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      nombre: sede.nombre,
      telefono: sede.telefono || undefined,
      direccion: sede.direccion || undefined,
    };
    if (sede.paisId !== undefined) payload['paisId'] = sede.paisId || null;
    if (sede.departamentoId !== undefined) payload['departamentoId'] = sede.departamentoId || null;
    if (sede.municipioId !== undefined) payload['municipioId'] = sede.municipioId || null;
    if (sede.correoElectronico !== undefined) payload['correoElectronico'] = sede.correoElectronico || undefined;
    if (sede.operadorAutorizado !== undefined) payload['operadorAutorizado'] = sede.operadorAutorizado || undefined;
    // Compatibilidad con el texto legado solo si no hay IDs.
    if (!sede.paisId && sede.departamentoLegado) payload['departamento'] = sede.departamentoLegado;
    if (!sede.departamentoId && sede.municipioLegado) payload['municipio'] = sede.municipioLegado;
    return payload;
  }
}
