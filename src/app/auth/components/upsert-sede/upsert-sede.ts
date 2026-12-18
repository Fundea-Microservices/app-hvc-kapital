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
  untracked,
} from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ISede } from '../../../../interfaces/auth';
import { CatalogoOpcionDto } from '../../../../interfaces/catalogos';
import { CatalogoService } from '../../../../services/auth/catalogo.service';

/** Código de la opción del catálogo PAIS que oculta "Operador Autorizado". */
const CODIGO_PAIS_GUATEMALA = 'GT';

@Component({
  selector: 'app-upsert-sede',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './upsert-sede.html',
  styleUrls: ['./upsert-sede.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertSedeComponent implements OnInit {
  private fb = inject(FormBuilder);
  private catalogoService = inject(CatalogoService);

  sede = input.required<ISede>();
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  @Output() save = new EventEmitter<ISede>();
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
      const s = this.sede();
      const esNueva = this.nuevo();

      // Solo debe reaccionar a cambios de la sede o del modo alta/edición.
      // Las lecturas internas se ejecutan sin rastreo para que elegir un país
      // o cargar catálogos no vuelva a construir el formulario y borre valores.
      untracked(() => {
        // Cada apertura del modal parte de los valores de la sede recibida.
        this.paisSeleccionado.set(null);
        this.departamentos.set([]);
        this.municipios.set([]);

        const group = this.fb.group({
          nombre: [s?.nombre ?? '', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
          pais: [s?.paisId ?? ''],
          departamento: [s?.departamentoId ?? ''],
          municipio: [s?.municipioId ?? ''],
          direccion: [s?.direccion ?? '', [Validators.maxLength(255)]],
          telefono: [s?.telefono ?? '', [Validators.maxLength(20)]],
          correoElectronico: [s?.correoElectronico ?? '', [Validators.email, Validators.maxLength(150)]],
          operadorAutorizado: [s?.operadorAutorizado ?? '', [Validators.maxLength(150)]],
        });

        // La ubicación desde catálogos solo se exige al crear: las sedes
        // existentes pueden conservar solo el texto legado.
        if (esNueva) {
          for (const campo of ['pais', 'departamento', 'municipio']) {
            const ctrl = group.get(campo);
            ctrl?.addValidators([Validators.required]);
            ctrl?.updateValueAndValidity({ emitEvent: false });
          }
        }

        this.form.set(group);

        if (this.paises().length > 0 && (s?.paisId || s?.pais || esNueva)) {
          if (s?.paisId || s?.pais) {
            void this.precargarUbicacion(s);
          } else {
            this.aplicarReglaOperador();
          }
        }
      });
    });
  }

  async ngOnInit(): Promise<void> {
    const resp = await this.catalogoService.getOpcionesPorCodigo('PAIS', { todos: true });
    this.paises.set(resp?.success ? resp.data.opciones ?? [] : []);
    this.cargandoPaises.set(false);

    const s = this.sede();
    if (s?.paisId || s?.pais) {
      await this.precargarUbicacion(s);
    }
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

  private async precargarUbicacion(s: ISede): Promise<void> {
    const form = this.form();
    const paises = this.paises();
    const paisId =
      s.paisId ??
      s.pais?.id ??
      paises.find(
        (p) =>
          p.codigo?.toUpperCase() === (s.pais?.codigo ?? '').toUpperCase() &&
          !!s.pais?.codigo,
      )?.id ??
      '';

    if (!paisId) {
      this.aplicarReglaOperador();
      return;
    }

    form.get('pais')?.setValue(paisId);
    this.paisSeleccionado.set(paises.find((p) => p.id === paisId) ?? null);
    await this.cargarDepartamentos(paisId);

    if (this.sede() !== s) return;

    const departamentos = this.departamentos();
    const departamentoId =
      s.departamentoId ??
      s.departamento?.id ??
      departamentos.find(
        (d) => d.nombre.toUpperCase() === (s.departamentoLegado ?? '').toUpperCase(),
      )?.id ??
      '';

    if (departamentoId) {
      form.get('departamento')?.setValue(departamentoId);
      await this.cargarMunicipios(departamentoId);
      if (this.sede() !== s) return;

      const municipios = this.municipios();
      const municipioId =
        s.municipioId ??
        s.municipio?.id ??
        municipios.find(
          (m) => m.nombre.toUpperCase() === (s.municipioLegado ?? '').toUpperCase(),
        )?.id ??
        '';
      if (municipioId) form.get('municipio')?.setValue(municipioId);
    }

    this.aplicarReglaOperador();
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
    const esNueva = this.nuevo();
    const value: ISede = {
      ...this.sede(),
      nombre: raw.nombre.trim(),
      telefono: raw.telefono || undefined,
      direccion: raw.direccion || undefined,
      correoElectronico: raw.correoElectronico?.trim() || null,
      operadorAutorizado: this.ocultarOperador()
        ? null
        : raw.operadorAutorizado?.trim() || null,
    };

    // En edición, no borrar la ubicación si el usuario no la seleccionó.
    if (esNueva || raw.pais) value.paisId = raw.pais || null;
    if (esNueva || raw.departamento) value.departamentoId = raw.departamento || null;
    if (esNueva || raw.municipio) value.municipioId = raw.municipio || null;

    this.save.emit(value);
  }

  onCancel() {
    this.cancel.emit();
  }
}
