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
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  CatalogoDto,
  CatalogoOpcionDto,
  CreateCatalogoOpcionRequest,
} from '../../../../interfaces/catalogos';
import {
  CATALOGO_CODIGO_PATTERN,
  normalizarCodigo,
} from '../../utils/catalogo.utils';

@Component({
  selector: 'app-upsert-catalogo-opcion',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './upsert-catalogo-opcion.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertCatalogoOpcionComponent {
  private readonly fb = inject(FormBuilder);

  opcion = input<CatalogoOpcionDto | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);
  /** Catálogo al que pertenece la opción. */
  catalogo = input<CatalogoDto | null>(null);
  /** Opciones del mismo catálogo: calculan el orden sugerido y las ramas. */
  opciones = input<CatalogoOpcionDto[]>([]);
  /** Opciones activas del catálogo padre (solo si el catálogo es hijo). */
  opcionesPadre = input<CatalogoOpcionDto[]>([]);
  /** Nombre del catálogo padre para el campo de solo lectura. */
  nombreCatalogoPadre = input<string>('');
  formKey = input<number>(0);

  @Output() save = new EventEmitter<CreateCatalogoOpcionRequest>();
  @Output() cancel = new EventEmitter<void>();

  form = signal<FormGroup>(this.fb.group({}));

  private lastFormKey = -1;

  constructor() {
    effect(() => {
      const key = this.formKey();
      if (key === this.lastFormKey) return;
      this.lastFormKey = key;

      const opcion = this.opcion();
      const esHijo = !!this.catalogo()?.catalogoPadreId;

      this.form.set(
        this.fb.group({
          codigo: [
            opcion?.codigo ?? '',
            [
              Validators.required,
              Validators.maxLength(30),
              Validators.pattern(CATALOGO_CODIGO_PATTERN),
            ],
          ],
          nombre: [
            opcion?.nombre ?? '',
            [Validators.required, Validators.maxLength(100)],
          ],
          orden: [
            opcion?.orden ?? this.siguienteOrden(),
            [Validators.required, Validators.min(1), Validators.pattern(/^[0-9]+$/)],
          ],
          opcionPadreId: [
            opcion?.opcionPadreId ?? '',
            esHijo ? [Validators.required] : [],
          ],
          porDefecto: [opcion?.porDefecto ?? false],
          activo: [opcion?.activo ?? true],
        })
      );

      // En un catálogo raíz no hay opción padre: se deshabilita el control (el
      // [disabled] de la plantilla lo sobrescribe el FormControl).
      if (!esHijo) {
        this.form().get('opcionPadreId')?.disable({ emitEvent: false });
      }
    });
  }

  get btnText(): string {
    return this.nuevo() ? 'Guardar opción' : 'Guardar cambios';
  }

  /** Un catálogo raíz no admite opción padre. */
  get catalogoEsRaiz(): boolean {
    return !this.catalogo()?.catalogoPadreId;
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

    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    const opcionPadreId = String(form.get('opcionPadreId')?.value ?? '').trim();

    this.save.emit({
      opcionPadreId: this.catalogoEsRaiz || !opcionPadreId ? null : opcionPadreId,
      codigo,
      nombre: String(form.get('nombre')?.value ?? '').trim(),
      orden: Number(form.get('orden')?.value),
      porDefecto: !!form.get('porDefecto')?.value,
      activo: !!form.get('activo')?.value,
    });
  }

  onCancel(): void {
    this.cancel.emit();
  }

  private siguienteOrden(): number {
    const ordenes = this.opciones().map((o) => o.orden);
    return (ordenes.length ? Math.max(...ordenes) : 0) + 1;
  }
}
