import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Output,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import type { CatalogoOpcionDto } from '../../../../interfaces/catalogos';
import {
  CampoFormularioPuesto,
  CrearPuestoOrganizacionalRequest,
  NIVEL_OPERATIVO,
  PuestoOrganizacionalDto,
  TIPO_LINEA_PUNTEADA,
} from '../../../../interfaces/estructura-organizacional';
import {
  etiquetaPuesto,
  normalizarCodigoPuesto,
} from '../../utils/estructura-organizacional.utils';

const CODIGO_PATTERN = /^[A-Z0-9-]+$/;

@Component({
  selector: 'app-upsert-puesto-organizacional',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './upsert-puesto-organizacional.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertPuestoOrganizacionalComponent {
  private readonly fb = inject(FormBuilder);

  /** Puesto a editar; `null` cuando se crea uno nuevo. */
  puesto = input<PuestoOrganizacionalDto | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  areas = input<CatalogoOpcionDto[]>([]);
  niveles = input<CatalogoOpcionDto[]>([]);
  tiposLinea = input<CatalogoOpcionDto[]>([]);

  /** Puestos activos candidatos a superior (sin el propio ni sus descendientes). */
  puestosReferencia = input<PuestoOrganizacionalDto[]>([]);
  /** Puestos activos candidatos a suplente (sin el propio ni sus descendientes). */
  puestosSuplentes = input<PuestoOrganizacionalDto[]>([]);

  /** Error de dominio devuelto por el backend, asociado a un campo. */
  errorCampo = input<{ campo: CampoFormularioPuesto | null; mensaje: string } | null>(null);
  formKey = input<number>(0);

  @Output() save = new EventEmitter<CrearPuestoOrganizacionalRequest>();
  @Output() cancel = new EventEmitter<void>();

  form = signal<FormGroup>(this.fb.group({}));
  private lastFormKey = -1;

  /**
   * El valor de un control de formulario no es reactivo para `computed`; este
   * espejo permite que el nivel seleccionado recalcule las opciones de puesto
   * superior en cuanto el usuario cambia el nivel.
   */
  private readonly nivelSeleccionadoId = signal('');

  readonly nivelSeleccionado = computed<CatalogoOpcionDto | null>(() => {
    const id = this.nivelSeleccionadoId();
    if (!id) return null;
    return this.niveles().find((nivel) => nivel.id === id) ?? null;
  });

  /**
   * Nivel inmediatamente anterior en el catálogo. Se resuelve por posición en
   * el orden (no por `orden - 1`) para tolerar escalas no consecutivas
   * (1, 2, 3… o 10, 20, 30…).
   */
  readonly nivelAnterior = computed<CatalogoOpcionDto | null>(() => {
    const nivel = this.nivelSeleccionado();
    if (!nivel) return null;

    const ordenados = [...this.niveles()].sort(
      (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')
    );
    const indice = ordenados.findIndex((item) => item.id === nivel.id);
    return indice > 0 ? ordenados[indice - 1] : null;
  });

  /** Solo el primer nivel del catálogo puede quedar sin puesto superior. */
  readonly esNivelRaiz = computed(
    () => !!this.nivelSeleccionado() && !this.nivelAnterior()
  );

  /** Un puesto OPERATIVO no admite línea punteada (ORG-ERR-003). */
  readonly bloqueaLineaPunteada = computed(
    () => this.nivelSeleccionado()?.codigo === NIVEL_OPERATIVO
  );

  readonly tiposLineaDisponibles = computed(() =>
    this.tiposLinea().filter(
      (tipo) => !(this.bloqueaLineaPunteada() && tipo.codigo === TIPO_LINEA_PUNTEADA)
    )
  );

  /**
   * Superior válido: activo y del nivel jerárquico inmediatamente anterior en
   * el catálogo (regla R4), ordenado por código.
   */
  readonly superiorOpciones = computed<PuestoOrganizacionalDto[]>(() => {
    const nivelAnterior = this.nivelAnterior();
    if (!nivelAnterior) return [];

    return this.puestosReferencia()
      .filter(
        (puesto) => puesto.activo && puesto.nivelJerarquicoId === nivelAnterior.id
      )
      .sort((a, b) =>
        a.codigo.localeCompare(b.codigo, 'es', { numeric: true, sensitivity: 'base' })
      );
  });

  get btnText(): string {
    return this.nuevo() ? 'Crear puesto' : 'Guardar cambios';
  }

  constructor() {
    effect(() => {
      const key = this.formKey();
      if (key === this.lastFormKey) return;
      this.lastFormKey = key;

      const puesto = this.puesto();
      const form = this.fb.group({
        codigo: [
          puesto?.codigo ?? '',
          [Validators.required, Validators.maxLength(20), Validators.pattern(CODIGO_PATTERN)],
        ],
        nombre: [puesto?.nombre ?? '', [Validators.required, Validators.maxLength(150)]],
        areaId: [puesto?.areaId ?? '', [Validators.required]],
        nivelJerarquicoId: [puesto?.nivelJerarquicoId ?? '', [Validators.required]],
        tipoLineaId: [puesto?.tipoLineaId ?? '', [Validators.required]],
        puestoSuperiorId: [puesto?.puestoSuperiorId ?? ''],
        puestoSuplenteId: [puesto?.puestoSuplenteId ?? ''],
        activo: [puesto?.activo ?? true],
      });

      // El cambio de nivel se observa en el propio control (no en el evento
      // `change` de la plantilla) para garantizar que el valor ya está
      // aplicado cuando se recalculan las opciones de puesto superior.
      this.nivelSeleccionadoId.set(String(puesto?.nivelJerarquicoId ?? ''));
      form.get('nivelJerarquicoId')?.valueChanges.subscribe(() => this.onNivelChange());

      this.form.set(form);
      this.syncSuperiorHabilitado();
    });
  }

  // ── Interacción de los selectores ────────────────────────────────────────

  onNivelChange(): void {
    const form = this.form();
    this.nivelSeleccionadoId.set(String(form.get('nivelJerarquicoId')?.value ?? ''));
    this.syncSuperiorHabilitado();

    // Si el nivel deja de ser raíz, el superior vuelve a ser obligatorio.
    const superior = form.get('puestoSuperiorId');
    if (superior) {
      const valor = String(superior.value ?? '');
      const sigueSiendoValido = this.superiorOpciones().some((puesto) => puesto.id === valor);
      if (!sigueSiendoValido) superior.setValue('');
      superior.markAsUntouched();
    }

    // OPERATIVO no permite línea punteada: se limpia la selección.
    const tipoLinea = form.get('tipoLineaId');
    const seleccion = this.tiposLineaDisponibles().find(
      (tipo) => tipo.id === String(tipoLinea?.value ?? '')
    );
    if (tipoLinea && !seleccion) tipoLinea.setValue('');
  }

  onCodigoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalizado = normalizarCodigoPuesto(input.value);
    if (input.value === normalizado) return;
    input.value = normalizado;
    this.form().get('codigo')?.setValue(normalizado);
  }

  onSubmit(): void {
    const form = this.form();
    const codigo = normalizarCodigoPuesto(String(form.get('codigo')?.value ?? ''));
    form.get('codigo')?.setValue(codigo);

    // El superior se deshabilita en el nivel raíz: un control deshabilitado no
    // se valida, así que se comprueba explícitamente en el submit.
    if (!this.esNivelRaiz() && !String(form.get('puestoSuperiorId')?.value ?? '')) {
      form.get('nivelJerarquicoId')?.markAsTouched();
      form.get('puestoSuperiorId')?.markAsTouched();
      return;
    }

    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    const areaId = String(form.get('areaId')?.value ?? '').trim();
    const nivelJerarquicoId = String(form.get('nivelJerarquicoId')?.value ?? '').trim();
    const tipoLineaId = String(form.get('tipoLineaId')?.value ?? '').trim();
    const puestoSuperiorId = String(form.get('puestoSuperiorId')?.value ?? '').trim();
    const puestoSuplenteId = String(form.get('puestoSuplenteId')?.value ?? '').trim();

    this.save.emit({
      codigo,
      nombre: String(form.get('nombre')?.value ?? '').trim(),
      areaId,
      nivelJerarquicoId,
      tipoLineaId,
      puestoSuperiorId: this.esNivelRaiz() || !puestoSuperiorId ? null : puestoSuperiorId,
      puestoSuplenteId: puestoSuplenteId || null,
      activo: !!form.get('activo')?.value,
    });
  }

  onCancel(): void {
    this.cancel.emit();
  }

  // ── Utilidades de plantilla ──────────────────────────────────────────────

  etiqueta(puesto: PuestoOrganizacionalDto): string {
    return etiquetaPuesto(puesto);
  }

  controlInvalido(nombre: string): boolean {
    const control = this.form().get(nombre);
    return !!control && control.touched && control.invalid;
  }

  mostrarError(campo: CampoFormularioPuesto): boolean {
    return this.errorCampo()?.campo === campo;
  }

  descripcionNivel(): string {
    const nivel = this.nivelSeleccionado();
    if (!nivel) return '';
    return nivel.nombre;
  }

  private syncSuperiorHabilitado(): void {
    const control: AbstractControl | null = this.form().get('puestoSuperiorId');
    if (!control) return;

    if (this.esNivelRaiz()) {
      control.setValue('', { emitEvent: false });
      if (control.enabled) control.disable({ emitEvent: false });
      return;
    }

    if (control.disabled) control.enable({ emitEvent: false });
  }
}
