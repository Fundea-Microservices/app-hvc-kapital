import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Output,
  inject,
  input,
  effect,
  signal,
  computed
} from '@angular/core';

import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, AsyncValidatorFn } from '@angular/forms';
import { IUsuario, IPuesto, IRol, ISucursal, METODOS_AUTENTICACION, ROL_DEFAULT_CONFIG_KEY, ROL_POR_DEFECTO_SENTINEL } from '../../../../interfaces/auth';
import { CatalogoOpcionDto } from '../../../../interfaces/catalogos';
import { UsuariosService } from '../../../../services/auth/usuarios.service';
import { ConfigService } from '../../../../services/auth/config.service';
import { CatalogoService } from '../../../../services/auth/catalogo.service';
import { ToastrService } from 'ngx-toastr';
import { from, of } from 'rxjs';
import { first, map } from 'rxjs/operators';

const fechaHoy = (): string => {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const normalizarFecha = (valor?: string | null): string => {
  if (!valor) return '';
  return String(valor).slice(0, 10);
};

@Component({
  selector: 'app-upsert-usuario',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './upsert-usuario.html',
  styleUrls: ['./upsert-usuario.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertUsuarioComponent {
  private fb = inject(FormBuilder);
  private usuariosService = inject(UsuariosService);
  private configService = inject(ConfigService);
  private catalogoService = inject(CatalogoService);
  private toastr = inject(ToastrService);
  public metodosDisponibles = METODOS_AUTENTICACION;
  readonly rolPorDefectoSentinel = ROL_POR_DEFECTO_SENTINEL;

  usuario = input.required<IUsuario>();
  roles = input<IRol[]>([]);
  puestos = input<IPuesto[]>([]);
  sucursales = input<ISucursal[]>([]);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);
  key = input<number>(0);
  autoEdit = input<boolean>(false);

  @Output() save = new EventEmitter<IUsuario>();
  @Output() cancel = new EventEmitter<void>();

  form = signal<FormGroup>(this.fb.group({}));
  resolviendoRol = signal(false);

  /** Visibilidad del campo "Contraseña" (solo al crear) */
  showClave = signal(false);

  /** Visibilidad del campo "Código de Autorización" (auth_code) */
  showAuthCode = signal(false);

  // ── Catálogos maestros ────────────────────────────────────────────────
  sexos = signal<CatalogoOpcionDto[]>([]);
  tiposDocumento = signal<CatalogoOpcionDto[]>([]);
  areas = signal<CatalogoOpcionDto[]>([]);
  paises = signal<CatalogoOpcionDto[]>([]);
  departamentos = signal<CatalogoOpcionDto[]>([]);
  municipios = signal<CatalogoOpcionDto[]>([]);

  paisSeleccionado = signal('');
  departamentoSeleccionado = signal('');

  departamentosDisponibles = computed(() => {
    const paisId = this.paisSeleccionado();
    if (!paisId) return [];
    return this.departamentos().filter((d) => d.opcionPadreId === paisId);
  });

  municipiosDisponibles = computed(() => {
    const departamentoId = this.departamentoSeleccionado();
    if (!departamentoId) return [];
    return this.municipios().filter((m) => m.opcionPadreId === departamentoId);
  });

  private catalogosCargados = false;

  constructor() {
    effect(() => {
      const isNuevo = this.nuevo();
      const u = this.usuario();
      const _ = this.key();

      this.paisSeleccionado.set(u?.paisId ?? '');
      this.departamentoSeleccionado.set(u?.departamentoId ?? '');

      if (!this.autoEdit() && !this.catalogosCargados) {
        this.catalogosCargados = true;
        void this.cargarCatalogos();
      }

      const newForm = this.fb.group({
        nombre1: [u?.nombre1 ?? '', [Validators.required, Validators.minLength(2)]],
        nombre2: [u?.nombre2 ?? ''],
        nombre3: [u?.nombre3 ?? ''],
        apellido1: [u?.apellido1 ?? '', [Validators.required, Validators.minLength(2)]],
        apellido2: [u?.apellido2 ?? ''],
        apellido3: [u?.apellido3 ?? ''],
        sexoId: [u?.sexoId ?? ''],
        tipoDocumento: [u?.tipoDocumento ?? ''],
        documento: [u?.documento ?? '', [Validators.maxLength(20)]],
        identificacionTributaria: [u?.identificacionTributaria ?? ''],
        fechaNacimiento: [normalizarFecha(u?.fechaNacimiento)],
        direccion: [u?.direccion ?? ''],
        codigoEmpleado: [u?.codigoEmpleado ?? ''],
        areaId: [u?.areaId ?? ''],
        fechaIngreso: [normalizarFecha(u?.fechaIngreso) || (isNuevo ? fechaHoy() : '')],
        paisId: [u?.paisId ?? ''],
        departamentoId: [u?.departamentoId ?? ''],
        municipioId: [u?.municipioId ?? ''],
        userName: [u?.userName ?? '', [Validators.required, Validators.minLength(4)]],
        correo: [u?.correo ?? '', [Validators.required, Validators.email]],
        telefono: [u?.telefono ?? '', [Validators.maxLength(20)]],
        metodoAutenticacion: [u?.metodoAutenticacion ?? 'Por Defecto', [Validators.required]] as any,
        rolId: [u?.rolId || ROL_POR_DEFECTO_SENTINEL, [Validators.required]],
        puestoId: [u?.puestoId ?? ''],
        sucursalId: [u?.sucursalId ?? ''],
        activo: [u?.activo ?? true],
        clave: [''],
        auth_code: this.fb.control(
          u?.auth_code ?? '',
          {
            validators: [Validators.minLength(3), Validators.maxLength(20)],
            asyncValidators: this.crearValidadorUnicidadAuthCode(u?.id),
            updateOn: 'blur',
          }
        ),
        autoriza: [u?.autoriza ?? false],
      });

      if (isNuevo) {
        newForm.get('clave')?.addValidators([Validators.required, Validators.minLength(6)]);
        newForm.reset({
          nombre1: '',
          nombre2: '',
          nombre3: '',
          apellido1: '',
          apellido2: '',
          apellido3: '',
          sexoId: '',
          tipoDocumento: '',
          documento: '',
          identificacionTributaria: '',
          fechaNacimiento: '',
          direccion: '',
          codigoEmpleado: '',
          areaId: '',
          fechaIngreso: fechaHoy(),
          paisId: '',
          departamentoId: '',
          municipioId: '',
          userName: '',
          correo: '',
          telefono: '',
          metodoAutenticacion: 'Por Defecto',
          rolId: ROL_POR_DEFECTO_SENTINEL,
          puestoId: '',
          sucursalId: '',
          activo: true,
          clave: '',
          auth_code: '',
          autoriza: false,
        });
        this.paisSeleccionado.set('');
        this.departamentoSeleccionado.set('');
      }

      // Reglas cruzadas autoriza ↔ auth_code.
      const autorizaCtrl = newForm.get('autoriza');
      const authCodeCtrl = newForm.get('auth_code');
      if (autorizaCtrl && authCodeCtrl) {
        autorizaCtrl.valueChanges.subscribe(valor => this.aplicarReglasAutoriza(valor, authCodeCtrl));
        this.aplicarReglasAutoriza(autorizaCtrl.value, authCodeCtrl);
      }

      this.form.set(newForm);
    });
  }

  private async cargarCatalogos(): Promise<void> {
    const [sexos, tiposDocumento, areas, paises, departamentos, municipios] = await Promise.all([
      this.catalogoService.getOpcionesPorCodigo('SEXO', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('TIPO_DOCUMENTO', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('AREA_UNIDAD', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('PAIS', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('DEPARTAMENTO', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('MUNICIPIO', { todos: true }),
    ]);

    const ordenar = (resp: any): CatalogoOpcionDto[] =>
      (resp?.data?.opciones ?? [])
        .filter((o: CatalogoOpcionDto) => o.activo)
        .sort((a: CatalogoOpcionDto, b: CatalogoOpcionDto) => a.orden - b.orden);

    this.sexos.set(ordenar(sexos));
    this.tiposDocumento.set(ordenar(tiposDocumento));
    this.areas.set(ordenar(areas));
    this.paises.set(ordenar(paises));
    this.departamentos.set(ordenar(departamentos));
    this.municipios.set(ordenar(municipios));
  }

  onPaisChange(paisId: string): void {
    this.paisSeleccionado.set(paisId);
    const departamentoActual = this.form().get('departamentoId')?.value;
    if (
      departamentoActual &&
      !this.departamentosDisponibles().some((d) => d.id === departamentoActual)
    ) {
      this.form().get('departamentoId')?.setValue('');
      this.form().get('municipioId')?.setValue('');
      this.departamentoSeleccionado.set('');
    }
  }

  onDepartamentoChange(departamentoId: string): void {
    this.departamentoSeleccionado.set(departamentoId);
    const municipioActual = this.form().get('municipioId')?.value;
    if (
      municipioActual &&
      !this.municipiosDisponibles().some((m) => m.id === municipioActual)
    ) {
      this.form().get('municipioId')?.setValue('');
    }
  }

  get btnText(): string {
    return this.nuevo() ? 'Crear Usuario' : 'Actualizar Usuario';
  }

  get mostrarAuthCode(): boolean {
    const v = this.form().get('autoriza')?.value;
    return v === true;
  }

  /**
   * Indica si el campo `auth_code` es obligatorio en el estado actual:
   *  - al CREAR un usuario con `autoriza = true`, siempre.
   *  - al EDITAR, solo si el usuario NO era autorizador previamente
   *    (transición autoriza false → true).
   * Si el usuario ya era autorizador, vacío = conservar el código de BD.
   */
  get authCodeRequerido(): boolean {
    if (this.autoEdit()) return false;
    return this.nuevo() || this.usuario()?.autoriza !== true;
  }

  rolTrackId(rol: IRol): string {
    return rol.id || rol.rolId || rol.nombre;
  }

  async onSubmit() {
    if (this.form().invalid || this.resolviendoRol()) return;

    const raw = this.form().value;
    const autoriza = raw.autoriza === true;
    const rolId = await this.resolverRolIdSeleccionado(raw.rolId);
    if (!rolId) return;

    const authCode = autoriza && typeof raw.auth_code === 'string' && raw.auth_code.trim() !== ''
      ? raw.auth_code.trim()
      : null;

    const textoONull = (valor: unknown): string | null => {
      const texto = typeof valor === 'string' ? valor.trim() : '';
      return texto === '' ? null : texto;
    };

    const value: IUsuario = {
      ...this.usuario(),
      ...raw,
      rolId,
      telefono: textoONull(raw.telefono),
      metodoAutenticacion: raw.metodoAutenticacion || 'Local',
      documento: textoONull(raw.documento),
      tipoDocumento: textoONull(raw.tipoDocumento),
      sexoId: raw.sexoId || undefined,
      identificacionTributaria: textoONull(raw.identificacionTributaria),
      fechaNacimiento: raw.fechaNacimiento || undefined,
      direccion: textoONull(raw.direccion),
      codigoEmpleado: textoONull(raw.codigoEmpleado),
      areaId: raw.areaId || undefined,
      fechaIngreso: raw.fechaIngreso || undefined,
      paisId: raw.paisId || undefined,
      departamentoId: raw.departamentoId || undefined,
      municipioId: raw.municipioId || undefined,
      puestoId: raw.puestoId || undefined,
      sucursalId: raw.sucursalId || undefined,
      auth_code: authCode,
      autoriza,
    } as IUsuario;
    this.save.emit(value);
  }

  /**
   * Reglas de negocio cruzadas entre los campos "autoriza" y "auth_code"
   *
   * @param valorAutoriza Valor actual del control "autoriza"
   * @param authCodeControl Control "auth_code" sobre el que se aplican las reglas
   */
  private aplicarReglasAutoriza(valorAutoriza: unknown, authCodeControl: AbstractControl): void {
    // En autoEdit esos campos no se muestran ni se editan (datos propios):
    // se conserva el valor tal cual para no bloquear el guardado del perfil.
    if (this.autoEdit()) return;

    const autoriza = valorAutoriza === true;

    // Se remueve y vuelve a agregar para no acumular el validador en cada toggle.
    authCodeControl.removeValidators(Validators.required);

    if (autoriza) {
      // Regla 1: obligatorio al crear o al editar un NO autorizador
      // (transición false → true). Si ya era autorizador, se permite vacío
      // para conservar el auth_code registrado en BD.
      if (this.authCodeRequerido) {
        authCodeControl.addValidators(Validators.required);
      }
      authCodeControl.updateValueAndValidity({ emitEvent: false });
      return;
    }

    // Reglas 2 y 3: sin autoriza no puede haber auth_code → se deja en null.
    authCodeControl.setValue(null, { emitEvent: false });
    authCodeControl.updateValueAndValidity({ emitEvent: false });
  }

  /**
   * El API solo acepta UUID. "Rol por Defecto" se resuelve con ROL_DEFAULT_ID.
   */
  private async resolverRolIdSeleccionado(rolId?: string | null): Promise<string | null> {
    const valor = (rolId || '').trim();
    if (valor && valor !== 'Por Defecto' && valor !== ROL_POR_DEFECTO_SENTINEL) {
      return valor;
    }

    this.resolviendoRol.set(true);
    try {
      const cfg = await this.configService.getConfigPorLlave(ROL_DEFAULT_CONFIG_KEY);
      const uuid = cfg?.data?.valor?.trim() || '';
      if (!uuid) {
        this.toastr.error('No está configurado el rol por defecto (ROL_DEFAULT_ID)', 'Error');
        return null;
      }
      return uuid;
    } finally {
      this.resolviendoRol.set(false);
    }
  }

  onCancel() {
    this.cancel.emit();
  }

  /**
   * Crea un validador asíncrono que verifica si el auth_code ya existe
   * en otro usuario. Se ejecuta al perder el foco (blur) del campo.
   *
   * @param excludeUserId ID del usuario que se está editando (se excluye de la validación)
   */
  private crearValidadorUnicidadAuthCode(excludeUserId?: string): AsyncValidatorFn {
    return (control: AbstractControl) => {
      const authCode = (control.value || '').toString().trim();

      // Si está vacío, no validar (el campo es opcional)
      if (!authCode) return of(null);

      return from(this.usuariosService.getUsuarioByAuthCode(authCode)).pipe(
        first(),
        map(resp => {
          // Si encontró un usuario con ese auth_code:
          if (resp?.data) {
            const usuario = resp.data as IUsuario;
            // Si es el mismo usuario que se está editando, es válido (su propio auth_code)
            if (excludeUserId && usuario.id === excludeUserId) {
              return null;
            }
            // Si es otro usuario, el auth_code está duplicado
            return { authCodeDuplicado: { authCode, usuarioExistente: usuario.userName } };
          }
          // No se encontró ningún usuario con ese auth_code → válido
          return null;
        })
      );
    };
  }
}
