import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  IConfig,
  IPermiso,
  IPuesto,
  IRol,
  ISede,
  IUsuario,
  MetodoAutenticacionEnum,
  ROL_DEFAULT_CONFIG_KEY,
  ROL_POR_DEFECTO_SENTINEL,
  TipoConfiguracion,
} from '../../../../interfaces/auth';
import { IConfigFuncionalidad, IConfigModulo } from '../../../../interfaces/config';
import { UpsertSedeComponent } from '../../../auth/components/upsert-sede/upsert-sede';
import { UpsertRolComponent } from '../../../auth/components/upsert-rol/upsert-rol';
import { UpsertPermisoComponent } from '../../../auth/components/upsert-permiso/upsert-permiso';
import { UpsertConfigComponent } from '../../../auth/components/upsert-config/upsert-config';
import { UpsertUsuarioComponent } from '../../../auth/components/upsert-usuario/upsert-usuario';
import { ConfigModuloService } from '../../../../services/auth/config-modulo.service';
import { ConfigFuncionalidadService } from '../../../../services/auth/config-funcionalidad.service';
import { RolService } from '../../../../services/auth/rol.service';
import { EstructuraOrganizacionalService } from '../../../../services/config/estructura-organizacional.service';
import { SedeService } from '../../../../services/auth/sede.service';
import { ConfigService } from '../../../../services/auth/config.service';

const limpiarTexto = (valor: unknown): string =>
  typeof valor === 'string' ? valor.trim() : '';

const limpiarId = (valor: unknown): string | undefined => {
  const texto = limpiarTexto(valor);
  if (
    !texto ||
    texto === 'undefined' ||
    texto === 'null' ||
    texto === 'Por Defecto' ||
    texto === ROL_POR_DEFECTO_SENTINEL
  ) {
    return undefined;
  }
  return texto;
};

// ── Sedes ───────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-sede-form-modal',
  standalone: true,
  imports: [UpsertSedeComponent],
  template: `
    <app-upsert-sede
      [sede]="sedeActual()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SedeFormModalComponent {
  sede = input<ISede | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  readonly sedeActual = computed<ISede>(
    () =>
      this.sede() ?? {
        nombre: '',
      }
  );

  alGuardar(sede: ISede): void {
    const payload: Record<string, unknown> = {
      nombre: limpiarTexto(sede.nombre),
      telefono: limpiarTexto(sede.telefono) || undefined,
      direccion: limpiarTexto(sede.direccion) || undefined,
      correoElectronico: limpiarTexto(sede.correoElectronico) || null,
      operadorAutorizado: limpiarTexto(sede.operadorAutorizado) || null,
    };

    const paisId = limpiarId(sede.paisId);
    const departamentoId = limpiarId(sede.departamentoId);
    const municipioId = limpiarId(sede.municipioId);
    if (paisId) payload['paisId'] = paisId;
    if (departamentoId) payload['departamentoId'] = departamentoId;
    if (municipioId) payload['municipioId'] = municipioId;

    // Compatibilidad temporal con el texto legado si no hay IDs.
    if (!paisId) {
      const departamento = limpiarTexto(sede.departamentoLegado);
      const municipio = limpiarTexto(sede.municipioLegado);
      if (departamento) payload['departamento'] = departamento;
      if (municipio) payload['municipio'] = municipio;
    }

    this.save.emit(payload);
  }
}

// ── Roles ────────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-rol-form-modal',
  standalone: true,
  imports: [UpsertRolComponent],
  template: `
    <app-upsert-rol
      [rol]="rolActual()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RolFormModalComponent {
  rol = input<IRol | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  readonly rolActual = computed<IRol>(
    () =>
      this.rol() ?? {
        nombre: '',
        invitado: false,
        activo: true,
        esAdmin: false,
        porDefecto: false,
        created_at: new Date(),
      }
  );

  alGuardar(rol: IRol): void {
    const base = { nombre: limpiarTexto(rol.nombre) };
    if (this.nuevo()) {
      this.save.emit({ ...base, porDefecto: !!rol.porDefecto });
      return;
    }
    this.save.emit({
      ...base,
      activo: !!rol.activo,
      invitado: !!rol.invitado,
      porDefecto: !!rol.porDefecto,
    });
  }
}

// ── Permisos ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-permiso-form-modal',
  standalone: true,
  imports: [UpsertPermisoComponent],
  template: `
    <app-upsert-permiso
      [permiso]="permisoActual()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PermisoFormModalComponent {
  permiso = input<IPermiso | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  readonly permisoActual = computed<IPermiso>(
    () =>
      this.permiso() ?? {
        codigo: '',
        modulo: '',
        accion: '',
        descripcion: '',
        activo: true,
        requires_auth: false,
        created_at: new Date(),
      }
  );

  alGuardar(permiso: IPermiso): void {
    this.save.emit({
      codigo: limpiarTexto(permiso.codigo).toUpperCase(),
      modulo: limpiarTexto(permiso.modulo),
      accion: limpiarTexto(permiso.accion),
      descripcion: limpiarTexto(permiso.descripcion),
      activo: !!permiso.activo,
      requires_auth: permiso.requires_auth ?? false,
    });
  }
}

// ── Parámetros Generales ─────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-config-form-modal',
  standalone: true,
  imports: [UpsertConfigComponent],
  template: `
    <app-upsert-config
      [config]="configActual()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      [modulos]="modulos()"
      [funcionalidades]="funcionalidades()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfigFormModalComponent implements OnInit {
  private readonly moduloService = inject(ConfigModuloService);
  private readonly funcionalidadService = inject(ConfigFuncionalidadService);

  config = input<IConfig | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  readonly modulos = signal<IConfigModulo[]>([]);
  readonly funcionalidades = signal<IConfigFuncionalidad[]>([]);

  readonly configActual = computed<IConfig>(
    () =>
      this.config() ?? {
        id: '',
        llave: '',
        valor: '',
        tipo: TipoConfiguracion.STRING,
        descripcion: '',
        activo: true,
        created_at: new Date(),
      }
  );

  async ngOnInit(): Promise<void> {
    const [mods, funcs] = await Promise.all([
      this.moduloService.getModulos({ todos: true }),
      this.funcionalidadService.getFuncionalidades({ todos: true }),
    ]);
    if (mods?.success) this.modulos.set(mods.data ?? []);
    if (funcs?.success) this.funcionalidades.set(funcs.data ?? []);
  }

  alGuardar(cfg: IConfig): void {
    const funcionalidadId = limpiarId(
      cfg.funcionalidadId || cfg.funcionalidad?.id
    );
    const payload: Record<string, unknown> = {
      llave: limpiarTexto(cfg.llave),
      tipo: cfg.tipo,
      valor: cfg.valor,
      descripcion: limpiarTexto(cfg.descripcion),
      activo: !!cfg.activo,
    };

    if (this.nuevo()) {
      payload['funcionalidadId'] = funcionalidadId;
    } else {
      const original = this.config();
      const funcionalidadAnterior =
        limpiarId(original?.funcionalidadId) ||
        limpiarId(original?.funcionalidad?.id);
      if (funcionalidadId && funcionalidadId !== funcionalidadAnterior) {
        payload['funcionalidadId'] = funcionalidadId;
      }
    }

    this.save.emit(payload);
  }
}

// ── Usuarios ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-usuario-form-modal',
  standalone: true,
  imports: [UpsertUsuarioComponent],
  template: `
    <app-upsert-usuario
      [usuario]="usuarioActual()"
      [roles]="roles()"
      [puestos]="puestos()"
      [sedes]="sedes()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsuarioFormModalComponent implements OnInit {
  private readonly rolService = inject(RolService);
  private readonly estructuraService = inject(EstructuraOrganizacionalService);
  private readonly sedeService = inject(SedeService);
  private readonly configService = inject(ConfigService);

  usuario = input<IUsuario | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  readonly roles = signal<IRol[]>([]);
  readonly puestos = signal<IPuesto[]>([]);
  readonly sedes = signal<ISede[]>([]);

  readonly usuarioActual = computed<IUsuario>(
    () =>
      this.usuario() ?? {
        id: '',
        nombreCompleto: '',
        nombre1: '',
        apellido1: '',
        userName: '',
        clave: '',
        correo: '',
        lastPasswordUpdate: new Date(),
        activo: true,
        rolId: '',
        puestoId: '',
        sedeId: '',
        created_at: new Date(),
        metodoAutenticacion: MetodoAutenticacionEnum.POR_DEFECTO,
      }
  );

  async ngOnInit(): Promise<void> {
    const [rolesResp, puestosResp, sedesResp] = await Promise.all([
      this.rolService.getRoles({ all: true }),
      this.estructuraService.listar({ todos: true, activo: true }),
      this.sedeService.getSedes({ limit: 200 }),
    ]);
    if (rolesResp?.success) this.roles.set(rolesResp.data ?? []);
    if (puestosResp?.success) {
      this.puestos.set(
        (puestosResp.data || []).map((puesto) => ({
          id: puesto.id,
          nombre: `${puesto.codigo} · ${puesto.nombre}`,
        }))
      );
    }
    if (sedesResp?.success) this.sedes.set(sedesResp.data ?? []);
  }

  async alGuardar(usuario: IUsuario): Promise<void> {
    const u = usuario as any;
    const rolId = await this.resolverRolId(u.rolId);
    if (!rolId) return;

    if (this.nuevo()) {
      this.save.emit(this.payloadCrear(u, rolId));
      return;
    }

    this.save.emit(this.payloadActualizar(u, rolId));
  }

  private async resolverRolId(rolId: unknown): Promise<string | null> {
    const valor = limpiarTexto(rolId);
    if (valor && valor !== 'Por Defecto' && valor !== ROL_POR_DEFECTO_SENTINEL) {
      return valor;
    }

    const cfg = await this.configService.getConfigPorLlave(ROL_DEFAULT_CONFIG_KEY);
    return limpiarTexto(cfg?.data?.valor) || null;
  }

  private nombreCompleto(u: Record<string, any>): string {
    const provisto = limpiarTexto(u['nombreCompleto']);
    if (provisto) return provisto;
    return [u['nombre1'], u['nombre2'], u['nombre3'], u['apellido1'], u['apellido2'], u['apellido3']]
      .map((parte) => limpiarTexto(parte))
      .filter(Boolean)
      .join(' ');
  }

  private payloadCrear(u: Record<string, any>, rolId: string): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      nombreCompleto: this.nombreCompleto(u),
      nombre1: limpiarTexto(u['nombre1']),
      apellido1: limpiarTexto(u['apellido1']),
      userName: limpiarTexto(u['userName']),
      correo: limpiarTexto(u['correo']),
      rolId,
      activo: u['activo'] ?? true,
    };

    const clave = limpiarTexto(u['clave']);
    if (clave) payload['clave'] = clave;

    for (const campo of [
      'nombre2', 'nombre3', 'apellido2', 'apellido3',
      'documento', 'tipoDocumento', 'identificacionTributaria',
      'fechaNacimiento', 'direccion', 'codigoEmpleado', 'fechaIngreso',
      'telefono', 'metodoAutenticacion', 'fotoUrl', 'huella',
    ]) {
      const valor = limpiarTexto(u[campo]);
      if (valor) payload[campo] = valor;
    }

    const puestoId = limpiarId(u['puestoId']);
    const sedeId = limpiarId(u['sedeId']);
    if (puestoId) payload['puestoId'] = puestoId;
    if (sedeId) payload['sedeId'] = sedeId;
    for (const campo of ['sexoId', 'areaId', 'paisId', 'departamentoId', 'municipioId']) {
      const id = limpiarId(u[campo]);
      if (id) payload[campo] = id;
    }

    const authCode = limpiarTexto(u['auth_code']);
    if (authCode) payload['auth_code'] = authCode;
    const autoriza = u['autoriza'] ?? u['autorizaAcciones'];
    if (autoriza !== undefined && autoriza !== null) {
      payload['autoriza'] = autoriza;
    }

    return payload;
  }

  private payloadActualizar(u: Record<string, any>, rolId: string): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      nombreCompleto: this.nombreCompleto(u),
      nombre1: limpiarTexto(u['nombre1']),
      nombre2: u['nombre2'],
      nombre3: u['nombre3'],
      apellido1: limpiarTexto(u['apellido1']),
      apellido2: u['apellido2'],
      apellido3: u['apellido3'],
      userName: limpiarTexto(u['userName']),
      correo: limpiarTexto(u['correo']),
      rolId,
      puestoId: limpiarId(u['puestoId']) ?? null,
      sedeId: limpiarId(u['sedeId']) ?? null,
      activo: !!u['activo'],
      sexoId: limpiarId(u['sexoId']) ?? null,
      areaId: limpiarId(u['areaId']) ?? null,
      paisId: limpiarId(u['paisId']) ?? null,
      departamentoId: limpiarId(u['departamentoId']) ?? null,
      municipioId: limpiarId(u['municipioId']) ?? null,
    };

    for (const campo of [
      'documento', 'tipoDocumento', 'identificacionTributaria',
      'fechaNacimiento', 'direccion', 'codigoEmpleado', 'fechaIngreso',
      'telefono', 'metodoAutenticacion', 'fotoUrl', 'huella',
    ]) {
      const valor = limpiarTexto(u[campo]);
      payload[campo] = valor || null;
    }

    const autoriza = u['autoriza'] ?? u['autorizaAcciones'];
    const authCode = limpiarTexto(u['auth_code']);
    if (authCode) {
      payload['auth_code'] = authCode;
    } else if (autoriza === false) {
      payload['auth_code'] = null;
    }
    if (autoriza !== undefined && autoriza !== null) {
      payload['autoriza'] = autoriza;
    }

    return payload;
  }
}

// ── Reset de contraseña ──────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-reset-clave-modal',
  standalone: true,
  template: `
    <form (submit)="$event.preventDefault(); guardar()" class="space-y-4">
      <p class="text-sm text-primary-light truncate">{{ userName() }}</p>

      <div>
        <label class="block text-sm font-medium mb-1 text-primary-dark">
          Nueva contraseña
        </label>
        <div class="relative">
          <input
            [type]="mostrar() ? 'text' : 'password'"
            [value]="clave()"
            (input)="clave.set($any($event.target).value)"
            class="w-full pl-3 pr-10 py-2 rounded-lg text-sm border border-primary-light focus:outline-none focus:ring-2 ring-primary"
            placeholder="Mínimo 6 caracteres"
            autocomplete="new-password"
          />
          <button
            type="button"
            (click)="mostrar.set(!mostrar())"
            class="absolute inset-y-0 right-0 flex items-center pr-3 text-xs text-primary-light hover:text-primary"
            [attr.aria-label]="mostrar() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
          >
            {{ mostrar() ? 'Ocultar' : 'Ver' }}
          </button>
        </div>
        @if (clave().length > 0 && clave().length < 6) {
          <div class="text-xs mt-1 text-danger">Mínimo 6 caracteres.</div>
        }
      </div>

      <div class="flex gap-3 justify-end">
        <button
          type="button"
          (click)="cancel.emit()"
          [disabled]="isLoading()"
          class="px-4 py-2 rounded-lg text-sm font-semibold border border-primary-light text-primary-dark disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          [disabled]="isLoading() || clave().length < 6"
          class="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-primary hover:opacity-90 disabled:opacity-50"
        >
          {{ isLoading() ? 'Guardando...' : 'Restablecer' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetClaveModalComponent {
  usuario = input<Record<string, unknown> | null>(null);
  nuevo = input<boolean>(false);
  isLoading = input<boolean>(false);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  readonly clave = signal('');
  readonly mostrar = signal(false);

  userName(): string {
    const valor = this.usuario()?.['userName'];
    return valor === null || valor === undefined ? '' : String(valor);
  }

  guardar(): void {
    const claveNueva = this.clave();
    const usuarioId = limpiarTexto(this.usuario()?.['id']);
    if (!usuarioId || claveNueva.length < 6 || this.isLoading()) return;
    this.save.emit({ usuarioId, claveNueva });
  }
}
