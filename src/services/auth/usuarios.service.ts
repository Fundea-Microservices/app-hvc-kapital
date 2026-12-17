import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpService } from '../HttpService';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { ApiResponse } from '../../interfaces/api-response';
import { IUsuario, IUpdateMiPerfil } from '../../interfaces/auth';
import { StorageService, StorageUploadData } from '../storage.service';
import { ConfigService } from './config.service';
import { ROL_DEFAULT_CONFIG_KEY, ROL_POR_DEFECTO_SENTINEL } from '../../interfaces/auth';

type UsuarioResponse = ApiResponse<IUsuario>;
type UsuarioListResponse = ApiResponse<IUsuario[]>;

@Injectable({ providedIn: 'root' })
export class UsuariosService extends HttpService {
  private readonly endpoints = {
    usuarios: '/auth/usuarios',
    miPerfil: '/auth/usuarios/mi-perfil',
    cambiarClave: '/auth/usuarios/cambiar-clave',
    resetClave: '/auth/usuarios/reset-clave',
    porAuthCode: '/auth/usuarios/por-auth-code',
  };

  constructor(http: HttpClient, private toastr: ToastrService, private storage: StorageService, private configService: ConfigService) {
    super(http);
  }

  /**
   * Los `<select>` opcionales devuelven '' (y 'undefined' si la opción se pintó
   * sin id). El API valida UUID, así que esos valores deben viajar como undefined.
   */
  private limpiarId(valor?: string | null): string | undefined {
    if (!valor || valor === 'undefined' || valor === 'null' || valor === 'Por Defecto' || valor === ROL_POR_DEFECTO_SENTINEL) {
      return undefined;
    }
    return valor;
  }

  /**
   * El API exige UUID de rol. Si el formulario aún trae el sentinel / "Por Defecto",
   * se resuelve contra la config ROL_DEFAULT_ID.
   */
  private async resolverRolId(rolId?: string | null): Promise<string | undefined> {
    const valor = this.limpiarId(rolId);
    if (valor) return valor;

    const cfg = await this.configService.getConfigPorLlave(ROL_DEFAULT_CONFIG_KEY);
    const uuid = cfg?.data?.valor?.trim();
    if (!uuid) {
      this.toastr.error('No está configurado el rol por defecto (ROL_DEFAULT_ID)', 'Error');
      return undefined;
    }
    return uuid;
  }

  async getUsuarios({ page = 1, limit = 10, busqueda = '', all = false , puestoNombre = ''} = {}): Promise<UsuarioListResponse | null> {
    try {
      let params: any = { page, limit, busqueda };
      if (all) params = { ...params, todos: all };
      if (puestoNombre) params = { ...params, puestoNombre}
      const resp = await firstValueFrom(this.get<UsuarioListResponse>(`${this.endpoints.usuarios}`, params));
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {      
      this.toastr.error(error?.error?.message || 'Error al obtener usuarios', 'Error');
      return null;
    }
  }

  async getUsuario(usuarioId: string): Promise<UsuarioResponse | null> {
    try {
      const resp = await firstValueFrom(this.get<UsuarioResponse>(`${this.endpoints.usuarios}/${usuarioId}`));
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {      
      this.toastr.error(error?.error?.message || 'Error al obtener usuario', 'Error');
      return null;
    }
  }

async createUsuario(usuario: Omit<IUsuario, 'usuarioId' | 'created_at' | 'updated_at' | 'deleted_at'>): Promise<UsuarioResponse | null> {
    try {
      const {
        nombre1,
        nombre2,
        nombre3,
        apellido1,
        apellido2,
        apellido3,
        nombreCompleto,
        userName,
        correo,
        clave,
        rolId,
        puestoId,
        sucursal_id,
        sucursalId,
        fotoUrl,
        huella,
        activo,
        documento,
        tipoDocumento,
        sexoId,
        identificacionTributaria,
        fechaNacimiento,
        direccion,
        codigoEmpleado,
        areaId,
        fechaIngreso,
        paisId,
        departamentoId,
        municipioId,
        telefono,
        metodoAutenticacion,
        lastPasswordUpdate,
        auth_code,
        autoriza,
        autorizaAcciones,
      } = usuario as any;

      // 1. Calcular nombreCompleto si no se provee
      const calculatedFullName = nombreCompleto && nombreCompleto.trim() !== ''
        ? nombreCompleto
        : [nombre1, nombre2, nombre3, apellido1, apellido2, apellido3]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();

      // 2. Resolver IDs obligatorios y opcionales. rolId siempre debe ser UUID.
      const finalRolId = await this.resolverRolId(rolId ?? (usuario as any)?.rol?.id ?? (usuario as any)?.rol?.rolId);
      if (!finalRolId) return null;
      const finalSucursalId = sucursalId ?? sucursal_id;
      const finalPuestoId = puestoId && puestoId.trim() !== '' ? puestoId : undefined;

      // 3. Payload base con los campos requeridos por el DTO
      const rawPayload: Record<string, any> = {
        nombreCompleto: calculatedFullName,
        nombre1: nombre1 || '',
        apellido1: apellido1 || '',
        userName: userName || '',
        correo: correo || '',
        rolId: finalRolId,
        activo: activo ?? true,        
      };

      // 4. Agregar opcionales solo si tienen valor real
      if (clave && clave.trim() !== '') rawPayload['clave'] = clave;
      if (nombre2 && nombre2.trim() !== '') rawPayload['nombre2'] = nombre2;
      if (nombre3 && nombre3.trim() !== '') rawPayload['nombre3'] = nombre3;
      if (apellido2 && apellido2.trim() !== '') rawPayload['apellido2'] = apellido2;
      if (apellido3 && apellido3.trim() !== '') rawPayload['apellido3'] = apellido3;
      if (documento && documento.trim() !== '') rawPayload['documento'] = documento;
      if (tipoDocumento && tipoDocumento.trim() !== '') rawPayload['tipoDocumento'] = tipoDocumento;
      if (identificacionTributaria && String(identificacionTributaria).trim() !== '') rawPayload['identificacionTributaria'] = String(identificacionTributaria).trim();
      if (fechaNacimiento) rawPayload['fechaNacimiento'] = fechaNacimiento;
      if (direccion && String(direccion).trim() !== '') rawPayload['direccion'] = String(direccion).trim();
      if (codigoEmpleado && String(codigoEmpleado).trim() !== '') rawPayload['codigoEmpleado'] = String(codigoEmpleado).trim();
      if (fechaIngreso) rawPayload['fechaIngreso'] = fechaIngreso;
      if (telefono && String(telefono).trim() !== '') rawPayload['telefono'] = String(telefono).trim();
      if (metodoAutenticacion) rawPayload['metodoAutenticacion'] = metodoAutenticacion;
      for (const [campo, valor] of Object.entries({ sexoId, areaId, paisId, departamentoId, municipioId })) {
        const id = this.limpiarId(valor as string | null | undefined);
        if (id) rawPayload[campo] = id;
      }

      if (finalPuestoId) rawPayload['puestoId'] = finalPuestoId;
      if (finalSucursalId && finalSucursalId.trim() !== '') rawPayload['sucursalId'] = finalSucursalId;
      if (fotoUrl && fotoUrl.trim() !== '') rawPayload['fotoUrl'] = fotoUrl;
      if (huella && huella.trim() !== '') rawPayload['huella'] = huella;
      if (typeof auth_code === 'string' && auth_code.trim() !== '') rawPayload['auth_code'] = auth_code.trim();
      const valorAutoriza = autoriza ?? autorizaAcciones;
      if (valorAutoriza !== undefined && valorAutoriza !== null) rawPayload['autoriza'] = valorAutoriza;

      // NOTA: Si el backend ya tiene @Type(() => Date) en el DTO, puedes descomentar la siguiente línea:
      //if (lastPasswordUpdate) rawPayload['lastPasswordUpdate'] = new Date(lastPasswordUpdate).toISOString();   

      const resp = await firstValueFrom(
        this.post<UsuarioResponse>(`${this.endpoints.usuarios}`, rawPayload)
      );

      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;

    } catch (error: any) {      
      if (error.status === 428) {        
        throw error;
      }      

      const apiMessage = Array.isArray(error?.error?.message)
        ? error.error.message.join(' | ')
        : error?.error?.message;

      this.toastr.error(apiMessage || 'Error al crear usuario', 'Error de Validación');
      return null;
    }
  }

  async updateUsuario(usuario: IUsuario): Promise<UsuarioResponse | null> {
    try {
      const {
        id, nombre1, nombre2, nombre3, apellido1, apellido2, apellido3,
        userName, correo, rolId, puestoId, sucursalId, activo,
        documento, tipoDocumento, telefono, metodoAutenticacion, fotoUrl, huella,
        sexoId, identificacionTributaria, fechaNacimiento, direccion,
        codigoEmpleado, areaId, fechaIngreso, paisId, departamentoId, municipioId,
        auth_code, autoriza, autorizaAcciones,
      } = usuario as any;

      const opcionalTexto = (valor: unknown): string | null => {
        const texto = typeof valor === 'string' ? valor.trim() : '';
        return texto === '' ? null : texto;
      };

      // Calcular nombreCompleto igual que en createUsuario
      const nombreCompleto = [nombre1, nombre2, nombre3, apellido1, apellido2, apellido3]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const finalRolId = await this.resolverRolId(rolId);
      if (!finalRolId) return null;

      const payload: Record<string, any> = {
        nombreCompleto,
        nombre1, nombre2, nombre3, apellido1, apellido2, apellido3,
        userName, correo, rolId: finalRolId,
        puestoId: this.limpiarId(puestoId) ?? null,
        sucursalId: this.limpiarId(sucursalId) ?? null,
        activo,
        documento: opcionalTexto(documento),
        tipoDocumento: opcionalTexto(tipoDocumento),
        telefono: opcionalTexto(telefono),
        metodoAutenticacion: metodoAutenticacion || undefined,
        fotoUrl: opcionalTexto(fotoUrl) ?? undefined,
        huella: opcionalTexto(huella) ?? undefined,
        sexoId: this.limpiarId(sexoId) ?? null,
        identificacionTributaria: opcionalTexto(identificacionTributaria),
        fechaNacimiento: opcionalTexto(fechaNacimiento),
        direccion: opcionalTexto(direccion),
        codigoEmpleado: opcionalTexto(codigoEmpleado),
        areaId: this.limpiarId(areaId) ?? null,
        fechaIngreso: opcionalTexto(fechaIngreso),
        paisId: this.limpiarId(paisId) ?? null,
        departamentoId: this.limpiarId(departamentoId) ?? null,
        municipioId: this.limpiarId(municipioId) ?? null,
      };
      const valorAutoriza = autoriza ?? autorizaAcciones;

      // auth_code: viaja solo si tiene valor real. Si el usuario no autoriza
      // (autoriza=false) y el código viene vacío/null, se envía null explícito
      // para limpiarlo en BD: no puede existir auth_code sin autoriza.
      const authCodeLimpio = typeof auth_code === 'string' ? auth_code.trim() : '';
      if (authCodeLimpio !== '') {
        payload['auth_code'] = authCodeLimpio;
      } else if (valorAutoriza === false) {
        payload['auth_code'] = null;
      }
      if (valorAutoriza !== undefined && valorAutoriza !== null) payload['autoriza'] = valorAutoriza;

      const resp = await firstValueFrom(this.put<UsuarioResponse>(`${this.endpoints.usuarios}/${id}`, payload));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;      
      this.toastr.error(error?.error?.message || 'Error al actualizar usuario', 'Error');
      return null;
    }
  }

  async deleteUsuario(usuarioId: string): Promise<UsuarioResponse | null> {
    try {
      const resp = await firstValueFrom(this.delete<UsuarioResponse>(`${this.endpoints.usuarios}/${usuarioId}`));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message, 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;      
      this.toastr.error(error?.error?.message || 'Error al eliminar usuario', 'Error');
      return null;
    }
  }

  /**
   * Actualiza los datos básicos del perfil del usuario AUTENTICADO (Mi Perfil).
   * PATCH /auth/usuarios/mi-perfil
   *
   * A diferencia de `updateUsuario` (PUT /auth/usuarios/:id):
   *  - El usuarioId lo toma el backend del token JWT (no viaja en URL ni body).
   *  - No requiere ser admin, permisos USR_EDITAR ni auth_code → sin flujo 428.
   *  - Solo acepta los campos de `IUpdateMiPerfil` (anti mass-assignment): el
   *    backend responde 400 si llega cualquier otro campo.
   *
   * @returns la respuesta con el usuario actualizado, o null en error.
   */
  async updateMiPerfil(dto: IUpdateMiPerfil): Promise<UsuarioResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.patch<UsuarioResponse>(this.endpoints.miPerfil, dto)
      );
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Mi perfil actualizado correctamente', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      // Sin flujo 428: este endpoint no exige auth_code. Cualquier otro error
      // (400 por campo no permitido / correo duplicado, 404, etc.) se notifica.
      this.toastr.error(error?.error?.message || 'Error al actualizar mi perfil', 'Error');
      return null;
    }
  }

  async cambiarClave(usuarioId: string, claveAnterior: string, claveNueva: string): Promise<ApiResponse | null> {
    try {
      const resp = await firstValueFrom(this.post<ApiResponse>(`${this.endpoints.cambiarClave}`, { usuarioId, claveAnterior, claveNueva }));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Contraseña actualizada', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;      
      this.toastr.error(error?.error?.message || 'Error al cambiar contraseña', 'Error');
      return null;
    }
  }

  async resetClave(usuarioId: string, claveNueva: string): Promise<ApiResponse | null> {
    try {
      const resp = await firstValueFrom(this.post<ApiResponse>(this.endpoints.resetClave, { usuarioId, claveNueva }));
      if (resp.body?.success) {
        this.toastr.success(resp.body.message || 'Contraseña restablecida', 'Éxito');
        return resp.body;
      }
      return null;
    } catch (error: any) {
      if (error.status === 428) throw error;      
      this.toastr.error(error?.error?.message || 'Error al restablecer contraseña', 'Error');
      return null;
    }
  }

  /**
   * Busca un usuario por su auth_code.
   * GET /auth/usuarios/por-auth-code/:auth_code
   *
   * Retorna el usuario si:
   * - El auth_code existe
   * - El usuario está activo
   * - El usuario tiene autoriza = true
   *
   * Retorna null si no se encuentra o hay error.
   * Útil para validar unicidad de auth_code al crear/editar usuarios.
   */
  async getUsuarioByAuthCode(authCode: string): Promise<UsuarioResponse | null> {
    try {
      const resp = await firstValueFrom(
        this.get<UsuarioResponse>(`${this.endpoints.porAuthCode}/${encodeURIComponent(authCode)}`)
      );
      if (resp.body?.success) return resp.body;
      return null;
    } catch (error: any) {
      // 400 con AUTH-19-02 significa que no existe usuario con ese auth_code
      // Esto es un resultado válido (no es error para nosotros)
      if (error?.status === 400) return null;      
      this.toastr.error(error?.error?.message || 'Error al buscar usuario por auth_code', 'Error');
      return null;
    }
  }

  /**
   * Sube la imagen de perfil usando el nuevo endpoint POST /v1/storage/upload/perfil.
   * Delega a StorageService.uploadPerfil.
   */
  async uploadPerfil(file: File, userName: string): Promise<ApiResponse<StorageUploadData> | null> {
    return this.storage.uploadPerfil(file, userName);
  }
}
