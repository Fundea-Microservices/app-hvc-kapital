import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { UiFiltro } from '../../../dynamic-ui/models/dynamic-ui.models';
import {
  FUENTES_FILTRO_UI,
  OPERADORES_FILTRO_UI,
  SolicitudEliminacion,
  SolicitudGuardado,
  TIPOS_CONTROL_UI,
} from '../../models/ui-builder.models';

/** Editor de filtros de pantalla, incluida la cascada `dependerDeFiltroId`. */
@Component({
  selector: 'app-filtros-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './filtros-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiltrosEditorComponent {
  private readonly fb = inject(FormBuilder);

  pantallaId = input<string>('');
  filtros = input<UiFiltro[]>([]);
  puedeCrear = input(true);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  guardar = output<SolicitudGuardado>();
  eliminar = output<SolicitudEliminacion>();
  vistaPrevia = output<UiFiltro[]>();

  readonly tiposControl = TIPOS_CONTROL_UI;
  readonly operadores = OPERADORES_FILTRO_UI;
  readonly fuentes = FUENTES_FILTRO_UI;

  editandoId = signal<string | null>(null);
  abierto = signal(false);

  readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    etiqueta: ['', Validators.required],
    tipoControl: ['TEXTO' as UiFiltro['tipoControl'], Validators.required],
    campoQuery: ['', Validators.required],
    operador: ['EQ' as UiFiltro['operador']],
    orden: [0],
    anchoPx: [''],
    placeholder: [''],
    fuenteTipo: ['ENDPOINT' as UiFiltro['fuenteTipo'], Validators.required],
    fuenteRef: [''],
    fuenteValorCampo: [''],
    fuenteTextoCampo: [''],
    valorPorDefecto: [''],
    dependerDeFiltroId: [''],
    limpiarSiNoCoincide: [true],
    visible: [true],
    activo: [true],
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.vistaPrevia.emit(this.borradores()));

    effect(() => {
      void this.pantallaId();
      this.abierto.set(false);
      this.editandoId.set(null);
    });
  }

  /** Filtros con el borrador del formulario aplicado. */
  borradores(): UiFiltro[] {
    const lista = this.filtros();
    if (!this.abierto()) return lista;

    const valor = this.form.getRawValue();
    if (!valor.codigo.trim() && !valor.etiqueta.trim()) return lista;

    const id = this.editandoId() ?? 'borrador-filtro';
    const ancho = Number(valor.anchoPx);

    const borrador: UiFiltro = {
      id,
      pantallaId: this.pantallaId(),
      codigo: valor.codigo.trim().toUpperCase() || 'BORRADOR',
      etiqueta: valor.etiqueta.trim() || 'Filtro',
      tipoControl: valor.tipoControl,
      campoQuery: valor.campoQuery.trim() || 'busqueda',
      operador: valor.operador,
      orden: Number(valor.orden) || 0,
      anchoPx: valor.anchoPx && Number.isFinite(ancho) ? ancho : null,
      placeholder: valor.placeholder.trim() || null,
      fuenteTipo: valor.fuenteTipo,
      fuenteRef: valor.fuenteRef.trim() || null,
      fuenteValorCampo: valor.fuenteValorCampo.trim() || null,
      fuenteTextoCampo: valor.fuenteTextoCampo.trim() || null,
      valorPorDefecto: valor.valorPorDefecto.trim() || null,
      dependerDeFiltroId: valor.dependerDeFiltroId || null,
      limpiarSiNoCoincide: valor.limpiarSiNoCoincide,
      visible: valor.visible,
      activo: valor.activo,
    };

    return [...lista.filter((filtro) => filtro.id !== id), borrador];
  }

  get editando(): UiFiltro | null {
    const id = this.editandoId();
    return id ? this.filtros().find((filtro) => filtro.id === id) ?? null : null;
  }

  get requiereFuenteRef(): boolean {
    const fuente = this.form.controls.fuenteTipo.value;
    return fuente === 'CATALOGO' || fuente === 'ENDPOINT' || fuente === 'DEPENDIENTE';
  }

  permitidosDepends(): UiFiltro[] {
    const id = this.editandoId();
    return this.filtros().filter((filtro) => filtro.id !== id);
  }

  textoDependencia(filtro: UiFiltro): string {
    if (!filtro.dependerDeFiltroId) return '—';

    const padre = this.filtros().find((item) => item.id === filtro.dependerDeFiltroId);
    return padre ? padre.etiqueta : 'filtro inexistente';
  }

  nuevo(): void {
    this.abierto.set(true);
    this.editandoId.set(null);
    this.form.reset({
      codigo: '',
      etiqueta: '',
      tipoControl: 'TEXTO',
      campoQuery: '',
      operador: 'LIKE',
      orden: this.filtros().length + 1,
      anchoPx: '',
      placeholder: '',
      fuenteTipo: 'ENDPOINT',
      fuenteRef: '',
      fuenteValorCampo: '',
      fuenteTextoCampo: '',
      valorPorDefecto: '',
      dependerDeFiltroId: '',
      limpiarSiNoCoincide: true,
      visible: true,
      activo: true,
    });
  }

  editar(filtro: UiFiltro): void {
    this.abierto.set(true);
    this.editandoId.set(filtro.id);
    this.form.reset({
      codigo: filtro.codigo,
      etiqueta: filtro.etiqueta,
      tipoControl: filtro.tipoControl,
      campoQuery: filtro.campoQuery,
      operador: filtro.operador,
      orden: filtro.orden,
      anchoPx: filtro.anchoPx === null ? '' : String(filtro.anchoPx),
      placeholder: filtro.placeholder ?? '',
      fuenteTipo: filtro.fuenteTipo,
      fuenteRef: filtro.fuenteRef ?? '',
      fuenteValorCampo: filtro.fuenteValorCampo ?? '',
      fuenteTextoCampo: filtro.fuenteTextoCampo ?? '',
      valorPorDefecto: filtro.valorPorDefecto ?? '',
      dependerDeFiltroId: filtro.dependerDeFiltroId ?? '',
      limpiarSiNoCoincide: filtro.limpiarSiNoCoincide,
      visible: filtro.visible,
      activo: filtro.activo,
    });
  }

  enviar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const valor = this.form.getRawValue();
    const ancho = Number(valor.anchoPx);

    const dto: Record<string, unknown> = {
      pantallaId: this.pantallaId(),
      codigo: valor.codigo.trim().toUpperCase(),
      etiqueta: valor.etiqueta.trim(),
      tipoControl: valor.tipoControl,
      campoQuery: valor.campoQuery.trim(),
      operador: valor.operador,
      orden: Number(valor.orden) || 0,
      anchoPx: valor.anchoPx && Number.isFinite(ancho) ? ancho : null,
      placeholder: valor.placeholder.trim() || null,
      fuenteTipo: valor.fuenteTipo,
      fuenteRef: valor.fuenteRef.trim() || null,
      fuenteValorCampo: valor.fuenteValorCampo.trim() || null,
      fuenteTextoCampo: valor.fuenteTextoCampo.trim() || null,
      valorPorDefecto: valor.valorPorDefecto.trim() || null,
      dependerDeFiltroId: valor.dependerDeFiltroId || null,
      limpiarSiNoCoincide: valor.limpiarSiNoCoincide,
      visible: valor.visible,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'filtros',
      id: this.editandoId() ?? undefined,
      dto,
    });
  }

  pedirEliminar(filtro: UiFiltro): void {
    if (window.confirm(`Se eliminará (lógicamente) el filtro "${filtro.codigo}".`)) {
      this.eliminar.emit({ recurso: 'filtros', id: filtro.id });
    }
  }

  cerrar(): void {
    this.abierto.set(false);
    this.editandoId.set(null);
  }
}
