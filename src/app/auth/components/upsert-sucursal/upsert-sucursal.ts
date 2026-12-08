import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  OnInit,
  Output,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ISucursal } from '../../../../interfaces/auth';
import { CatalogoOpcionDto } from '../../../../interfaces/catalogos';
import { CatalogoService } from '../../../../services/auth/catalogo.service';

/** Código de la opción del catálogo PAIS que oculta "Operador Autorizado". */
const CODIGO_PAIS_GUATEMALA = 'GT';

@Component({
  selector: 'app-upsert-sucursal',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './upsert-sucursal.html',
  styleUrls: ['./upsert-sucursal.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertSucursalComponent implements OnInit {
  private fb = inject(FormBuilder);
  private catalogoService = inject(CatalogoService);

  sucursal = input.required<ISucursal>();
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  @Output() save = new EventEmitter<ISucursal>();
  @Output() cancel = new EventEmitter<void>();

  form = signal<FormGroup>(this.fb.group({}));

  // ── Catálogos maestros (PAIS → DEPARTAMENTO → MUNICIPIO) ──────────────────
  paises = signal<CatalogoOpcionDto[]>([]);
  departamentos = signal<CatalogoOpcionDto[]>([]);
  municipios = signal<CatalogoOpcionDto[]>([]);
  cargandoPaises = signal(true);
  cargandoDepartamentos = signal(false);
  cargandoMunicipios = signal(false);

  private paisSeleccionado = signal<CatalogoOpcionDto | null>(null);

  /** Guatemala no exige operador autorizado: el campo se oculta y se limpia. */
  ocultarOperador = computed(
    () => (this.paisSeleccionado()?.codigo ?? '').trim().toUpperCase() === CODIGO_PAIS_GUATEMALA
  );

  constructor() {
    effect(() => {
      const s = this.sucursal();
      const esNueva = this.nuevo();

      // Cada apertura del modal parte de una ubicación sin seleccionar.
      this.paisSeleccionado.set(null);
      this.departamentos.set([]);
      this.municipios.set([]);

      const group = this.fb.group({
        nombre: [s?.nombre ?? '', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
        pais: [''],
        departamento: [''],
        municipio: [''],
        direccion: [s?.direccion ?? '', [Validators.maxLength(255)]],
        telefono: [s?.telefono ?? '', [Validators.maxLength(20)]],
        correoElectronico: ['', [Validators.email, Validators.maxLength(150)]],
        operadorAutorizado: ['', [Validators.maxLength(150)]],
      });

      // La ubicación desde catálogos solo se exige al crear: las sedes
      // existentes conservan municipio/departamento en texto.
      if (esNueva) {
        for (const campo of ['pais', 'departamento', 'municipio']) {
          const ctrl = group.get(campo);
          ctrl?.addValidators([Validators.required]);
          ctrl?.updateValueAndValidity({ emitEvent: false });
        }
      }

      this.form.set(group);
    });
  }

  async ngOnInit(): Promise<void> {
    const resp = await this.catalogoService.getOpcionesPorCodigo('PAIS', { todos: true });
    this.paises.set(resp?.success ? resp.data.opciones ?? [] : []);
    this.cargandoPaises.set(false);
  }

  // ── Cascada de catálogos ─────────────────────────────────────────────────

  onPaisChange(paisId: string): void {
    const pais = this.paises().find((opcion) => opcion.id === paisId) ?? null;
    this.paisSeleccionado.set(pais);

    const form = this.form();
    form.get('departamento')?.setValue('');
    form.get('municipio')?.setValue('');
    this.departamentos.set([]);
    this.municipios.set([]);

    this.aplicarReglaOperador();
    void this.cargarDepartamentos(paisId);
  }

  onDepartamentoChange(departamentoId: string): void {
    const form = this.form();
    form.get('municipio')?.setValue('');
    this.municipios.set([]);
    void this.cargarMunicipios(departamentoId);
  }

  private async cargarDepartamentos(paisId: string): Promise<void> {
    if (!paisId) {
      this.departamentos.set([]);
      return;
    }

    this.cargandoDepartamentos.set(true);
    const resp = await this.catalogoService.getOpcionesPorCodigo('DEPARTAMENTO', {
      todos: true,
      opcionPadreId: paisId,
    });
    this.departamentos.set(resp?.success ? resp.data.opciones ?? [] : []);
    this.cargandoDepartamentos.set(false);
  }

  private async cargarMunicipios(departamentoId: string): Promise<void> {
    if (!departamentoId) {
      this.municipios.set([]);
      return;
    }

    this.cargandoMunicipios.set(true);
    const resp = await this.catalogoService.getOpcionesPorCodigo('MUNICIPIO', {
      todos: true,
      opcionPadreId: departamentoId,
    });
    this.municipios.set(resp?.success ? resp.data.opciones ?? [] : []);
    this.cargandoMunicipios.set(false);
  }

  /**
   * Regla de negocio: con Guatemala el campo "Operador Autorizado" no se
   * muestra, no se exige y se limpia. Con cualquier otro país vuelve a
   * mostrarse como obligatorio.
   */
  private aplicarReglaOperador(): void {
    const ctrl = this.form().get('operadorAutorizado');
    if (!ctrl) return;

    ctrl.clearValidators();

    if (this.ocultarOperador()) {
      ctrl.setValue('');
    } else if (this.paisSeleccionado()) {
      ctrl.addValidators([Validators.required, Validators.maxLength(150)]);
    } else {
      ctrl.addValidators([Validators.maxLength(150)]);
    }

    ctrl.updateValueAndValidity({ emitEvent: false });
  }

  onSubmit() {
    if (this.form().invalid) {
      this.form().markAllAsTouched();
      return;
    }

    const raw = this.form().getRawValue();
    const departamento = this.departamentos().find((opcion) => opcion.id === raw.departamento);
    const municipio = this.municipios().find((opcion) => opcion.id === raw.municipio);

    // El endpoint actual solo acepta nombre, municipio, departamento, telefono y
    // direccion: los catálogos se traducen a su nombre y los campos nuevos
    // quedan únicamente en el formulario hasta que backend los implemente.
    const value: ISucursal = {
      ...this.sucursal(),
      nombre: raw.nombre,
      departamento: departamento?.nombre ?? this.sucursal()?.departamento ?? '',
      municipio: municipio?.nombre ?? this.sucursal()?.municipio ?? '',
      telefono: raw.telefono || undefined,
      direccion: raw.direccion || undefined,
    };
    this.save.emit(value);
  }

  onCancel() {
    this.cancel.emit();
  }
}
