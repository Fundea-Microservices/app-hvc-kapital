import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { HttpService } from '../HttpService';
import { ApiResponse } from '../../interfaces/api-response';
import {
  ActualizarOpcionesPuestoRequest,
  ActualizarPuestoOrganizacionalRequest,
  CrearPuestoOrganizacionalRequest,
  ListarPuestosQuery,
  OrganigramaDataDto,
  OrganigramaQuery,
  PuestoOrganizacionalDto,
} from '../../interfaces/estructura-organizacional';

export type PuestoResponse = ApiResponse<PuestoOrganizacionalDto>;
export type PuestoListResponse = ApiResponse<PuestoOrganizacionalDto[]>;
export type OrganigramaResponse = ApiResponse<OrganigramaDataDto>;

/**
 * Puestos organizacionales (`config.PuestoOrganizacional`) y organigrama
 * corporativo (`/estructura-organizacional`).
 *
 * Las lecturas avisan con toastr y devuelven `null`. Las escrituras NO muestran
 * toastr: re-lanzan el error para que la página resuelva el flujo de
 * autorización (428) y marque el campo correspondiente (`ORG-ERR-*`).
 */
@Injectable({ providedIn: 'root' })
export class EstructuraOrganizacionalService extends HttpService {
  private readonly base = '/estructura-organizacional';

  constructor(http: HttpClient, private toastr: ToastrService) {
    super(http);
  }

  async listar(query: ListarPuestosQuery = {}): Promise<PuestoListResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<PuestoListResponse>(this.base, this.toParams(query))
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener los puestos organizacionales');
      return null;
    }
  }

  async obtener(id: string): Promise<PuestoResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<PuestoResponse>(`${this.base}/${id}`)
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al obtener el puesto organizacional');
      return null;
    }
  }

  async organigrama(query: OrganigramaQuery = {}): Promise<OrganigramaResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<OrganigramaResponse>(
          `${this.base}/organigrama`,
          this.toParams(query)
        )
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      this.showError(error, 'Error al generar el organigrama');
      return null;
    }
  }

  async crear(dto: CrearPuestoOrganizacionalRequest): Promise<PuestoResponse> {
    const resp = await firstValueFrom(this.post<PuestoResponse>(this.base, dto));
    return resp.body as PuestoResponse;
  }

  async actualizar(
    id: string,
    dto: ActualizarPuestoOrganizacionalRequest
  ): Promise<PuestoResponse> {
    const resp = await firstValueFrom(
      this.patch<PuestoResponse>(`${this.base}/${id}`, dto)
    );
    return resp.body as PuestoResponse;
  }

  async actualizarOpciones(
    id: string,
    dto: ActualizarOpcionesPuestoRequest
  ): Promise<PuestoResponse> {
    const resp = await firstValueFrom(
      this.patch<PuestoResponse>(`${this.base}/${id}/opciones`, dto)
    );
    return resp.body as PuestoResponse;
  }

  async eliminar(id: string): Promise<PuestoResponse> {
    const resp = await firstValueFrom(
      this.delete<PuestoResponse>(`${this.base}/${id}`)
    );
    return resp.body as PuestoResponse;
  }

  private toParams(query: object): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    for (const [clave, valor] of Object.entries(query)) {
      if (valor === undefined || valor === null || valor === '') continue;
      params[clave] = valor;
    }
    return params;
  }

  private showError(error: any, fallback: string): void {
    console.log('🚀 ~ EstructuraOrganizacionalService ~ error:', error);
    const raw = error?.error?.message;
    const message = Array.isArray(raw) ? raw.join('\n') : raw || fallback;
    this.toastr.error(message, 'Error');
  }
}
