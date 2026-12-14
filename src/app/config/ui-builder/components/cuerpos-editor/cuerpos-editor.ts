import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { merge } from 'rxjs';
import { UiColumna } from '../../../dynamic-ui/models/dynamic-ui.models';
import {
  ALINEACIONES_UI,
  METODOS_HTTP_UI,
  ORIGENES_COLUMNA_UI,
  SolicitudEliminacion,
  SolicitudGuardado,
  TIPOS_DATO_UI,
  UiCuerpoAdmin,
  UiPermisoAdmin,
} from '../../models/ui-builder.models';

type ModoEditor = 'ninguno' | 'cuerpo' | 'columna';

/** Editor de cuerpos de pantalla (TABLA/COMPONENTE) y de sus columnas. */
@Component({
  selector: 'app-cuerpos-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './cuerpos-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CuerposEditorComponent {
  private readonly fb = inject(FormBuilder);

  pantallaId = input<string>('');
  cuerpos = input<UiCuerpoAdmin[]>([]);
  permisos = input<UiPermisoAdmin[]>([]);
  puedeCrear = input(true);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  guardar = output<SolicitudGuardado>();
  eliminar = output<SolicitudEliminacion>();
  vistaPrevia = output<UiCuerpoAdmin[]>();

  readonly origenes = ORIGENES_COLUMNA_UI;
  readonly tiposDato = TIPOS_DATO_UI;
  readonly alineaciones = ALINEACIONES_UI;
  readonly metodos = METODOS_HTTP_UI;

  modo = signal<ModoEditor>('ninguno');
  cuerpoEditId = signal<string | null>(null);
  columnaEditId = signal<string | null>(null);
  cuerpoActivoId = signal<string | null>(null);

  readonly cuerpoActivo = computed<UiCuerpoAdmin | null>(() => {
    const id = this.cuerpoActivoId();
    const lista = this.cuerpos();
    return (id ? lista.find((cuerpo) => cuerpo.id === id) : null) ?? lista[0] ?? null;
  });

  readonly formCuerpo = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    titulo: [''],
    tipo: ['TABLA' as UiCuerpoAdmin['tipo'], Validators.required],
    componenteCodigo: [''],
    endpointDatos: [''],
    metodoDatos: ['GET' as '' | (typeof METODOS_HTTP_UI)[number]],
    paginado: [true],
    campoIdFila: ['id'],
    campoTotal: ['metadata.total'],
    ordenPorDefecto: [''],
    paramsFijosJson: [''],
    permisoId: [''],
    orden: [0],
    esPredeterminado: [true],
    visible: [true],
    activo: [true],
  });

  readonly formColumna = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    etiqueta: ['', Validators.required],
    origen: ['CAMPO' as UiColumna['origen'], Validators.required],
    campoCodigo: [''],
    lookupRef: [''],
    tipoDato: ['TEXTO' as UiColumna['tipoDato']],
    alineacion: ['IZQ' as UiColumna['alineacion']],
    anchoPx: [''],
    formateadorCodigo: [''],
    permisoId: [''],
    orden: [0],
    visible: [true],
    activo: [true],
  });

  constructor() {
    merge(this.formCuerpo.valueChanges, this.formColumna.valueChanges)
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.vistaPrevia.emit(this.borradores()));

    effect(() => {
      const pantallaId = this.pantallaId();
      void pantallaId;

      this.modo.set('ninguno');
      this.cuerpoEditId.set(null);
      this.columnaEditId.set(null);

      const lista = this.cuerpos();
      if (lista.length > 0 && !lista.some((cuerpo) => cuerpo.id === this.cuerpoActivoId())) {
        this.cuerpoActivoId.set(lista[0].id);
      }
    });
  }

  /** Cuerpos con los borradores de cuerpo/columna aplicados. */
  borradores(): UiCuerpoAdmin[] {
    const lista = this.cuerpos();
    if (!this.pantallaId()) return lista;

    let resultado = lista;

    if (this.modo() === 'cuerpo') {
      const valor = this.formCuerpo.getRawValue();

      if (valor.codigo.trim() || valor.endpointDatos.trim()) {
        const id = this.cuerpoEditId() ?? 'borrador-cuerpo';
        const previo = lista.find((cuerpo) => cuerpo.id === id);

        const borrador: UiCuerpoAdmin = {
          id,
          pantallaId: this.pantallaId(),
          codigo: valor.codigo.trim().toUpperCase() || 'BORRADOR',
          titulo: valor.titulo.trim() || null,
          tipo: valor.tipo,
          componenteCodigo: valor.componenteCodigo.trim() || null,
          endpointDatos: valor.endpointDatos.trim() || null,
          metodoDatos: valor.metodoDatos || null,
          paginado: valor.paginado,
          campoIdFila: valor.campoIdFila.trim() || null,
          campoTotal: valor.campoTotal.trim() || null,
          ordenPorDefecto: valor.ordenPorDefecto.trim() || null,
          paramsFijosJson: valor.paramsFijosJson.trim() || null,
          permisoId: valor.permisoId || null,
          orden: Number(valor.orden) || 0,
          esPredeterminado: valor.esPredeterminado,
          visible: valor.visible,
          activo: valor.activo,
          columnas: previo?.columnas ?? [],
        };

        resultado = [...lista.filter((cuerpo) => cuerpo.id !== id), borrador];
      }
    }

    if (this.modo() !== 'columna') return resultado;

    const cuerpo = this.cuerpoActivo();
    if (!cuerpo) return resultado;

    const valor = this.formColumna.getRawValue();
    if (!valor.codigo.trim() && !valor.etiqueta.trim()) return resultado;

    const idColumna = this.columnaEditId() ?? 'borrador-columna';
    const ancho = Number(valor.anchoPx);

    const columna: UiColumna = {
      id: idColumna,
      cuerpoId: cuerpo.id,
      codigo: valor.codigo.trim().toUpperCase() || 'BORRADOR',
      etiqueta: valor.etiqueta.trim() || 'Columna',
      origen: valor.origen,
      campoCodigo: valor.campoCodigo.trim() || null,
      lookupRef: valor.lookupRef.trim() || null,
      tipoDato: valor.tipoDato,
      alineacion: valor.alineacion,
      anchoPx: valor.anchoPx && Number.isFinite(ancho) ? ancho : null,
      formateadorCodigo: valor.formateadorCodigo.trim() || null,
      visible: valor.visible,
      permisoId: valor.permisoId || null,
      orden: Number(valor.orden) || 0,
      activo: valor.activo,
    };

    return resultado.map((item) =>
      item.id === cuerpo.id
        ? {
            ...item,
            columnas: [
              ...item.columnas.filter((existente) => existente.id !== idColumna),
              columna,
            ],
          }
        : item
    );
  }

  get jsonCuerpoInvalido(): boolean {
    const texto = this.formCuerpo.controls.paramsFijosJson.value.trim();
    if (!texto) return false;

    try {
      JSON.parse(texto);
      return false;
    } catch {
      return true;
    }
  }

  get columnaEditando(): UiColumna | null {
    const id = this.columnaEditId();
    const columnas = this.cuerpoActivo()?.columnas ?? [];
    return id ? columnas.find((columna) => columna.id === id) ?? null : null;
  }

  get cuerpoEditando(): UiCuerpoAdmin | null {
    const id = this.cuerpoEditId();
    return id ? this.cuerpos().find((cuerpo) => cuerpo.id === id) ?? null : null;
  }

  seleccionarCuerpo(cuerpo: UiCuerpoAdmin): void {
    this.cuerpoActivoId.set(cuerpo.id);
    this.modo.set('ninguno');
  }

  columnas(): UiColumna[] {
    return [...(this.cuerpoActivo()?.columnas ?? [])].sort((a, b) => a.orden - b.orden);
  }

  codigoPermiso(permisoId: string | null): string {
    if (!permisoId) return '—';
    return this.permisos().find((permiso) => permiso.id === permisoId)?.codigo ?? permisoId;
  }

  nuevoCuerpo(): void {
    this.modo.set('cuerpo');
    this.cuerpoEditId.set(null);
    this.formCuerpo.reset({
      codigo: '',
      titulo: '',
      tipo: 'TABLA',
      componenteCodigo: '',
      endpointDatos: '/v1/',
      metodoDatos: 'GET',
      paginado: true,
      campoIdFila: 'id',
      campoTotal: 'metadata.total',
      ordenPorDefecto: '',
      paramsFijosJson: '',
      permisoId: '',
      orden: this.cuerpos().length + 1,
      esPredeterminado: this.cuerpos().length === 0,
      visible: true,
      activo: true,
    });
  }

  editarCuerpo(cuerpo: UiCuerpoAdmin): void {
    this.cuerpoActivoId.set(cuerpo.id);
    this.modo.set('cuerpo');
    this.cuerpoEditId.set(cuerpo.id);
    this.formCuerpo.reset({
      codigo: cuerpo.codigo,
      titulo: cuerpo.titulo ?? '',
      tipo: cuerpo.tipo,
      componenteCodigo: cuerpo.componenteCodigo ?? '',
      endpointDatos: cuerpo.endpointDatos ?? '',
      metodoDatos: cuerpo.metodoDatos ?? '',
      paginado: cuerpo.paginado,
      campoIdFila: cuerpo.campoIdFila ?? '',
      campoTotal: cuerpo.campoTotal ?? '',
      ordenPorDefecto: cuerpo.ordenPorDefecto ?? '',
      paramsFijosJson: cuerpo.paramsFijosJson ?? '',
      permisoId: cuerpo.permisoId ?? '',
      orden: cuerpo.orden,
      esPredeterminado: cuerpo.esPredeterminado,
      visible: cuerpo.visible,
      activo: cuerpo.activo,
    });
  }

  guardarCuerpo(): void {
    if (this.formCuerpo.invalid || this.jsonCuerpoInvalido) {
      this.formCuerpo.markAllAsTouched();
      return;
    }

    const valor = this.formCuerpo.getRawValue();
    const dto: Record<string, unknown> = {
      pantallaId: this.pantallaId(),
      codigo: valor.codigo.trim().toUpperCase(),
      titulo: valor.titulo.trim() || null,
      tipo: valor.tipo,
      componenteCodigo:
        valor.tipo === 'COMPONENTE' ? valor.componenteCodigo.trim() || null : null,
      endpointDatos: valor.tipo === 'TABLA' ? valor.endpointDatos.trim() || null : null,
      metodoDatos: valor.metodoDatos || null,
      paginado: valor.paginado,
      campoIdFila: valor.campoIdFila.trim() || null,
      campoTotal: valor.campoTotal.trim() || null,
      ordenPorDefecto: valor.ordenPorDefecto.trim() || null,
      paramsFijosJson: valor.paramsFijosJson.trim() || null,
      permisoId: valor.permisoId || null,
      orden: Number(valor.orden) || 0,
      esPredeterminado: valor.esPredeterminado,
      visible: valor.visible,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'cuerpos',
      id: this.cuerpoEditId() ?? undefined,
      dto,
    });
  }

  pedirEliminarCuerpo(cuerpo: UiCuerpoAdmin): void {
    if (
      window.confirm(
        `Se eliminará (lógicamente) el cuerpo "${cuerpo.codigo}".\n\n` +
          'El backend rechaza el borrado si tiene columnas.'
      )
    ) {
      this.eliminar.emit({ recurso: 'cuerpos', id: cuerpo.id });
    }
  }

  nuevaColumna(): void {
    const cuerpo = this.cuerpoActivo();
    if (!cuerpo) return;

    this.modo.set('columna');
    this.columnaEditId.set(null);
    this.formColumna.reset({
      codigo: '',
      etiqueta: '',
      origen: 'CAMPO',
      campoCodigo: '',
      lookupRef: '',
      tipoDato: 'TEXTO',
      alineacion: 'IZQ',
      anchoPx: '',
      formateadorCodigo: '',
      permisoId: '',
      orden: (cuerpo.columnas?.length ?? 0) + 1,
      visible: true,
      activo: true,
    });
  }

  editarColumna(columna: UiColumna): void {
    this.modo.set('columna');
    this.columnaEditId.set(columna.id);
    this.formColumna.reset({
      codigo: columna.codigo,
      etiqueta: columna.etiqueta,
      origen: columna.origen,
      campoCodigo: columna.campoCodigo ?? '',
      lookupRef: columna.lookupRef ?? '',
      tipoDato: columna.tipoDato,
      alineacion: columna.alineacion,
      anchoPx: columna.anchoPx === null ? '' : String(columna.anchoPx),
      formateadorCodigo: columna.formateadorCodigo ?? '',
      permisoId: columna.permisoId ?? '',
      orden: columna.orden,
      visible: columna.visible,
      activo: columna.activo,
    });
  }

  guardarColumna(): void {
    const cuerpo = this.cuerpoActivo();
    if (!cuerpo || this.formColumna.invalid) {
      this.formColumna.markAllAsTouched();
      return;
    }

    const valor = this.formColumna.getRawValue();
    const ancho = Number(valor.anchoPx);

    const dto: Record<string, unknown> = {
      cuerpoId: cuerpo.id,
      codigo: valor.codigo.trim().toUpperCase(),
      etiqueta: valor.etiqueta.trim(),
      origen: valor.origen,
      campoCodigo: valor.campoCodigo.trim() || null,
      lookupRef: valor.lookupRef.trim() || null,
      tipoDato: valor.tipoDato,
      alineacion: valor.alineacion,
      anchoPx: valor.anchoPx && Number.isFinite(ancho) ? ancho : null,
      formateadorCodigo: valor.formateadorCodigo.trim() || null,
      permisoId: valor.permisoId || null,
      orden: Number(valor.orden) || 0,
      visible: valor.visible,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'columnas',
      id: this.columnaEditId() ?? undefined,
      dto,
    });
  }

  pedirEliminarColumna(columna: UiColumna): void {
    if (window.confirm(`Se eliminará (lógicamente) la columna "${columna.codigo}".`)) {
      this.eliminar.emit({ recurso: 'columnas', id: columna.id });
    }
  }

  cerrar(): void {
    this.modo.set('ninguno');
    this.cuerpoEditId.set(null);
    this.columnaEditId.set(null);
  }
}
