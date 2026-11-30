import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Output,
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
import { InfoTooltipComponent } from '../../../shared/components/info-tooltip/info-tooltip';
import { CatalogoDto, CreateCatalogoRequest } from '../../../../interfaces/catalogos';
import {
  IConfigFuncionalidad,
  IConfigModulo,
} from '../../../../interfaces/config';
import {
  CATALOGO_CODIGO_PATTERN,
  normalizarCodigo,
} from '../../utils/catalogo.utils';

@Component({
  selector: 'app-upsert-catalogo',
  standalone: true,
  imports: [ReactiveFormsModule, InfoTooltipComponent],
  templateUrl: './upsert-catalogo.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertCatalogoComponent {
  private readonly fb = inject(FormBuilder);

  /** Catálogo a editar; null cuando se crea uno nuevo. */
  catalogo = input<CatalogoDto | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);
  modulos = input<IConfigModulo[]>([]);
  funcionalidades = input<IConfigFuncionalidad[]>([]);
  /** Catálogos que pueden actuar como padre (raíces, sin el propio). */
  catalogosPadre = input<CatalogoDto[]>([]);
  /** Opciones registradas del catálogo editado: bloquea el cambio de padre. */
  opcionesRegistradas = input<number>(0);
  formKey = input<number>(0);

  @Output() save = new EventEmitter<CreateCatalogoRequest>();
  @Output() cancel = new EventEmitter<void>();

  form = signal<FormGroup>(this.fb.group({}));

  private lastFormKey = -1;

  constructor() {
    effect(() => {
      const key = this.formKey();
      if (key === this.lastFormKey) return;
      this.lastFormKey = key;

      const catalogo = this.catalogo();
      const funcionalidadId = catalogo?.funcionalidadId ?? '';
      const moduloId = this.moduloDeFuncionalidad(funcionalidadId);

      const form = this.fb.group({
        moduloId: [moduloId, [Validators.required]],
        funcionalidadId: [funcionalidadId, [Validators.required]],
        catalogoPadreId: [catalogo?.catalogoPadreId ?? ''],
        codigo: [
          catalogo?.codigo ?? '',
          [
            Validators.required,
            Validators.maxLength(30),
            Validators.pattern(CATALOGO_CODIGO_PATTERN),
          ],
        ],
        nombre: [
          catalogo?.nombre ?? '',
          [Validators.required, Validators.maxLength(100)],
        ],
        descripcion: [
          catalogo?.descripcion ?? '',
          [Validators.maxLength(255)],
        ],
        activo: [catalogo?.activo ?? true],
      });

      this.form.set(form);
      this.syncDeshabilitados();
    });

    // El estado deshabilitado depende de datos que cargan después de abrir el
    // modal (opciones registradas) y no puede fijarse con [disabled] en la
    // plantilla: el FormControl lo sobrescribe.
    effect(() => {
      this.form();
      this.nuevo();
      this.opcionesRegistradas();
      this.syncDeshabilitados();
    });
  }

  private syncDeshabilitados(): void {
    const form = this.form();
    const funcionalidad = form.get('funcionalidadId');
    const padre = form.get('catalogoPadreId');
    if (!funcionalidad || !padre) return;

    const moduloId = String(form.get('moduloId')?.value ?? '').trim();
    this.aplicarDeshabilitado(funcionalidad, !moduloId);
    this.aplicarDeshabilitado(padre, this.padreBloqueado);
  }

  private aplicarDeshabilitado(control: AbstractControl, deshabilitado: boolean): void {
    if (deshabilitado && control.enabled) control.disable({ emitEvent: false });
    if (!deshabilitado && control.disabled) control.enable({ emitEvent: false });
  }

  get btnText(): string {
    return this.nuevo() ? 'Guardar catálogo' : 'Guardar cambios';
  }

  /** No se puede mover de catálogo padre cuando ya tiene opciones (CAT-ERR-05). */
  get padreBloqueado(): boolean {
    return !this.nuevo() && this.opcionesRegistradas() > 0;
  }

  /** Módulo elegido en el formulario, si existe en el catálogo. */
  moduloSeleccionado(): IConfigModulo | undefined {
    const id = String(this.form().get('moduloId')?.value ?? '');
    return this.modulos().find((m) => m.id === id);
  }

  /** Descripción del módulo elegido, para la burbuja de información. */
  descripcionModulo(): string {
    return (this.moduloSeleccionado()?.descripcion || '').trim();
  }

  /** Funcionalidad elegida en el formulario, si existe en el catálogo. */
  funcionalidadSeleccionada(): IConfigFuncionalidad | undefined {
    const id = String(this.form().get('funcionalidadId')?.value ?? '');
    return this.funcionalidades().find((f) => f.id === id);
  }

  /** Descripción de la funcionalidad elegida, para la burbuja de información. */
  descripcionFuncionalidad(): string {
    return (this.funcionalidadSeleccionada()?.descripcion || '').trim();
  }

  funcionalidadesDelModulo(moduloId: string): IConfigFuncionalidad[] {
    if (!moduloId) return [];
    return this.funcionalidades()
      .filter((f) => f.moduloId === moduloId)
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  }

  onModuloChange(moduloId: string): void {
    const actual = String(this.form().get('funcionalidadId')?.value ?? '');
    if (actual) {
      const pertenece = this.funcionalidades().some(
        (f) => f.id === actual && f.moduloId === moduloId
      );
      if (!pertenece) this.form().get('funcionalidadId')?.setValue('');
    }
    this.syncDeshabilitados();
  }

  onCodigoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const upper = normalizarCodigo(input.value);
    if (input.value === upper) return;
    input.value = upper;
    this.form().get('codigo')?.setValue(upper);
  }

  onSubmit(): void {
    const form = this.form();
    const codigo = normalizarCodigo(String(form.get('codigo')?.value ?? ''));
    form.get('codigo')?.setValue(codigo);

    // La funcionalidad se deshabilita mientras no hay módulo; un control
    // deshabilitado no se valida, así que se comprueba explícitamente.
    const funcionalidadId = String(form.get('funcionalidadId')?.value ?? '').trim();
    if (!funcionalidadId) {
      form.get('moduloId')?.markAsTouched();
      form.get('funcionalidadId')?.markAsTouched();
      return;
    }

    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    const catalogoPadreId = String(form.get('catalogoPadreId')?.value ?? '').trim();
    const descripcion = String(form.get('descripcion')?.value ?? '').trim();

    this.save.emit({
      funcionalidadId,
      catalogoPadreId: catalogoPadreId ? catalogoPadreId : null,
      codigo,
      nombre: String(form.get('nombre')?.value ?? '').trim(),
      descripcion: descripcion ? descripcion : null,
      activo: !!form.get('activo')?.value,
    });
  }

  onCancel(): void {
    this.cancel.emit();
  }

  private moduloDeFuncionalidad(funcionalidadId: string): string {
    if (!funcionalidadId) return '';
    return (
      this.funcionalidades().find((f) => f.id === funcionalidadId)?.moduloId ?? ''
    );
  }
}
