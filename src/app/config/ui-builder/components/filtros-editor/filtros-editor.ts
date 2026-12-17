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
import { InfoTooltipComponent } from '../../../../shared/components/info-tooltip/info-tooltip';
import { ModalGenericoComponent } from '../../../../shared/components/modal-generico/modal-generico';
import {
  ModuloCuerpoBorrador,
  ModuloFiltroBorrador,
  nuevaClave,
} from '../../models/modulo-borrador.models';
import {
  FUENTES_FILTRO_UI,
  OPERADORES_FILTRO_UI,
  TIPOS_CONTROL_UI,
} from '../../models/ui-builder.models';

type ModoFiltro = 'ver' | 'editar';

export interface FiltroModalState {
  filtro: ModuloFiltroBorrador;
  modo: ModoFiltro;
}

/**
 * Editor de filtros del asistente de módulos.
 *
 * Trabaja directamente sobre el borrador (`ModuloFiltroBorrador[]`): cada
 * cambio se emite al instante para que la vista previa reactiva lo refleje,
 * pero nada se persiste hasta que la página pulsa “Guardar módulo”.
 *
 * - Listado compacto con acciones Ver / Editar / Quitar.
 * - Formulario dentro de `app-modal-generico`.
 * - Orden validado como entero ≥ 1 y renumerado 1..n al cerrar/agregar/quitar.
 * - La dependencia evita ciclos ofreciendo solo filtros no descendientes.
 */
@Component({
  selector: 'app-filtros-editor',
  standalone: true,
  imports: [ReactiveFormsModule, ModalGenericoComponent, InfoTooltipComponent],
  templateUrl: './filtros-editor.html',
  changeDetection: ChangeDetectionStrategy.Default,
})
export class FiltrosEditorComponent {
  private readonly fb = inject(FormBuilder);

  filtros = input<ModuloFiltroBorrador[]>([]);
  /** Cuerpos del borrador para asignar el filtro a una pestaña. */
  cuerpos = input<ModuloCuerpoBorrador[]>([]);
  puedeCrear = input(true);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  /** Lista completa con el borrador aplicado. */
  cambio = output<ModuloFiltroBorrador[]>();

  readonly tiposControl = TIPOS_CONTROL_UI;
  readonly operadores = OPERADORES_FILTRO_UI;
  readonly fuentes = FUENTES_FILTRO_UI;

  modal = signal<FiltroModalState | null>(null);

  /** Clave del filtro recién abierto; evita cerrar el modal antes de que el input se actualice. */
  private filtroRecienAbierto: string | null = null;

  readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    etiqueta: ['', Validators.required],
    cuerpoId: [''],
    tipoControl: ['TEXTO' as ModuloFiltroBorrador['tipoControl'], Validators.required],
    campoQuery: ['', Validators.required],
    operador: ['LIKE' as ModuloFiltroBorrador['operador']],
    orden: [1],
    anchoPx: [''],
    placeholder: [''],
    fuenteTipo: ['MODULO' as ModuloFiltroBorrador['fuenteTipo'], Validators.required],
    fuenteRef: [''],
    fuenteValorCampo: [''],
    fuenteTextoCampo: [''],
    valorPorDefecto: [''],
    dependerDeClave: [''],
    limpiarSiNoCoincide: [true],
    visible: [true],
    activo: [true],
  });

  /** Filtros visibles ordenados por `orden` (empate estable por `clave`). */
  readonly filtrosOrdenados = computed(() =>
    [...this.filtros()].sort(
      (a, b) => a.orden - b.orden || a.clave.localeCompare(b.clave)
    )
  );

  readonly requiereFuenteRef = computed(() => {
    const fuente = this.form.controls.fuenteTipo.value;
    return fuente === 'CATALOGO' || fuente === 'ENDPOINT' || fuente === 'DEPENDIENTE';
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.aplicarFormulario());

    // Si el borrador se reemplaza (nuevo módulo/carga), cierra el modal huérfano.
    effect(() => {
      const lista = this.filtros();
      const actual = this.modal();

      if (actual && this.filtroRecienAbierto === actual.filtro.clave) {
        this.filtroRecienAbierto = null;
        return;
      }

      if (actual && !lista.some((filtro) => filtro.clave === actual.filtro.clave)) {
        this.modal.set(null);
      }
    });
  }

  // ── Listado ───────────────────────────────────────────────────────────────

  textoDependencia(filtro: ModuloFiltroBorrador): string {
    if (!filtro.dependerDeClave) return '—';
    const padre = this.filtros().find((item) => item.clave === filtro.dependerDeClave);
    return padre ? padre.etiqueta || padre.codigo || 'filtro sin nombre' : 'filtro inexistente';
  }

  /** Filtros que pueden ser padre de `filtro` (sin ciclos). */
  filtrosPadre(filtro: ModuloFiltroBorrador): ModuloFiltroBorrador[] {
    return this.filtros().filter(
      (otro) =>
        otro.clave !== filtro.clave && !this.esDescendiente(otro, filtro)
    );
  }

  ver(filtro: ModuloFiltroBorrador): void {
    this.modal.set({ filtro, modo: 'ver' });
  }

  editar(filtro: ModuloFiltroBorrador): void {
    if (!this.puedeEditar() || this.ocupado()) return;
    this.abrir(filtro, 'editar');
  }

  nuevo(): void {
    if (!this.puedeCrear() || this.ocupado()) return;

    const filtro: ModuloFiltroBorrador = {
      clave: nuevaClave('filtro'),
      cuerpoId: null,
      codigo: '',
      etiqueta: '',
      tipoControl: 'TEXTO',
      campoQuery: '',
      operador: 'LIKE',
      orden: this.filtros().length + 1,
      anchoPx: null,
      placeholder: '',
      fuenteTipo: 'MODULO',
      fuenteRef: '',
      fuenteValorCampo: '',
      fuenteTextoCampo: '',
      valorPorDefecto: '',
      dependerDeClave: '',
      limpiarSiNoCoincide: true,
      visible: true,
      activo: true,
    };

    this.abrir(filtro, 'editar');
    this.renumerarLista([...this.filtros(), filtro]);
  }

  quitar(filtro: ModuloFiltroBorrador): void {
    if (!this.puedeEliminar() || this.ocupado()) return;

    const etiqueta = filtro.codigo || filtro.etiqueta || 'sin código';
    if (!window.confirm(`Se quitará el filtro "${etiqueta}".`)) return;

    const lista = this.filtros().filter((item) => item.clave !== filtro.clave);
    for (const item of lista) {
      if (item.dependerDeClave === filtro.clave) item.dependerDeClave = '';
    }

    if (this.modal()?.filtro.clave === filtro.clave) this.modal.set(null);
    this.renumerarLista(lista);
  }

  cerrar(): void {
    this.modal.set(null);
    this.renumerarLista(this.filtros());
  }

  // ── Resumen (modo Ver) ────────────────────────────────────────────────────

  /** Cuerpos ya persistidos (con id) a los que se puede asignar el filtro. */
  cuerposConId(): ModuloCuerpoBorrador[] {
    return this.cuerpos().filter((cuerpo) => !!cuerpo.id);
  }

  nombreCuerpo(cuerpoId: string | null): string {
    if (!cuerpoId) return 'Global (todos)';
    const cuerpo = this.cuerpos().find((item) => item.id === cuerpoId);
    return cuerpo ? (cuerpo.titulo || cuerpo.codigo) : cuerpoId;
  }

  resumenFiltro(
    filtro: ModuloFiltroBorrador
  ): Array<{ etiqueta: string; valor: string }> {
    return [
      { etiqueta: 'Código', valor: filtro.codigo || '—' },
      { etiqueta: 'Etiqueta', valor: filtro.etiqueta || '—' },
      { etiqueta: 'Cuerpo / pestaña', valor: this.nombreCuerpo(filtro.cuerpoId) },
      { etiqueta: 'Control', valor: filtro.tipoControl },
      { etiqueta: 'Campo query', valor: filtro.campoQuery || '—' },
      { etiqueta: 'Operador', valor: filtro.operador },
      {
        etiqueta: 'Fuente',
        valor: `${filtro.fuenteTipo}${filtro.fuenteRef ? ' · ' + filtro.fuenteRef : ''}`,
      },
      { etiqueta: 'Campo valor', valor: filtro.fuenteValorCampo || 'id (por defecto)' },
      { etiqueta: 'Campo texto', valor: filtro.fuenteTextoCampo || 'nombre (por defecto)' },
      { etiqueta: 'Valor por defecto', valor: filtro.valorPorDefecto || '—' },
      { etiqueta: 'Depende de', valor: this.textoDependencia(filtro) },
      {
        etiqueta: 'Limpiar si no coincide',
        valor: filtro.limpiarSiNoCoincide ? 'Sí' : 'No',
      },
      { etiqueta: 'Orden', valor: String(filtro.orden) },
      { etiqueta: 'Ancho', valor: filtro.anchoPx ? `${filtro.anchoPx}px` : 'Automático' },
      { etiqueta: 'Placeholder', valor: filtro.placeholder || '—' },
      { etiqueta: 'Visible', valor: filtro.visible ? 'Sí' : 'No' },
      { etiqueta: 'Activo', valor: filtro.activo ? 'Sí' : 'No' },
    ];
  }

  // ── Ayudas de fuente (compartidas con el modal) ───────────────────────────

  /** `MODULO`/`FUNCIONALIDAD` no exigen `fuenteRef`: vacío = todos. */
  fuenteRefOpcional(filtro: ModuloFiltroBorrador): boolean {
    return filtro.fuenteTipo === 'MODULO' || filtro.fuenteTipo === 'FUNCIONALIDAD';
  }

  fuenteRefPlaceholder(filtro: ModuloFiltroBorrador): string {
    switch (filtro.fuenteTipo) {
      case 'MODULO':
        return 'Todos los Módulos';
      case 'FUNCIONALIDAD':
        return 'Todas las Funcionalidades';
      case 'CATALOGO':
        return 'Código del catálogo (p. ej. SUCURSALES)';
      case 'ENDPOINT':
        return '/ruta/del/endpoint';
      case 'DEPENDIENTE':
        return '/ruta/dependiente';
      default:
        return '';
    }
  }

  textoFuenteFiltro(filtro: ModuloFiltroBorrador): string {
    switch (filtro.fuenteTipo) {
      case 'MODULO':
        return 'Sin referencia se listan Todos los Módulos. Es un valor por defecto del frontend: no altera el backend.';
      case 'FUNCIONALIDAD':
        return 'Sin referencia se listan Todas las Funcionalidades. Es un valor por defecto del frontend: no altera el backend.';
      case 'CATALOGO':
        return 'Código del catálogo; las opciones se leen de /catalogos/codigo/:codigo/opciones.';
      case 'ENDPOINT':
        return 'Ruta relativa (sin /v1) que devuelve las opciones del filtro.';
      case 'DEPENDIENTE':
        return 'Ruta que recibe el valor del filtro padre como parámetro de consulta.';
      default:
        return '';
    }
  }

  // ── Internos ──────────────────────────────────────────────────────────────

  private abrir(filtro: ModuloFiltroBorrador, modo: ModoFiltro): void {
    this.filtroRecienAbierto = filtro.clave;
    this.modal.set({ filtro, modo });
    if (modo !== 'editar') return;

    this.form.reset(
      {
        codigo: filtro.codigo,
        etiqueta: filtro.etiqueta,
        cuerpoId: filtro.cuerpoId ?? '',
        tipoControl: filtro.tipoControl,
        campoQuery: filtro.campoQuery,
        operador: filtro.operador,
        orden: filtro.orden,
        anchoPx: filtro.anchoPx === null ? '' : String(filtro.anchoPx),
        placeholder: filtro.placeholder,
        fuenteTipo: filtro.fuenteTipo,
        fuenteRef: filtro.fuenteRef,
        fuenteValorCampo: filtro.fuenteValorCampo,
        fuenteTextoCampo: filtro.fuenteTextoCampo,
        valorPorDefecto: filtro.valorPorDefecto,
        dependerDeClave: filtro.dependerDeClave,
        limpiarSiNoCoincide: filtro.limpiarSiNoCoincide,
        visible: filtro.visible,
        activo: filtro.activo,
      },
      { emitEvent: false }
    );
  }

  private aplicarFormulario(): void {
    const estado = this.modal();
    if (!estado || estado.modo !== 'editar') return;

    const valor = this.form.getRawValue();
    const orden = Math.max(1, Math.floor(Number(valor.orden) || 1));
    if (valor.orden !== orden) {
      this.form.controls.orden.setValue(orden, { emitEvent: false });
    }

    const ancho = Number(valor.anchoPx);
    const filtro = estado.filtro;

    filtro.codigo = valor.codigo.trim().toUpperCase();
    filtro.etiqueta = valor.etiqueta.trim();
    filtro.cuerpoId = valor.cuerpoId || null;
    filtro.tipoControl = valor.tipoControl;
    filtro.campoQuery = valor.campoQuery.trim();
    filtro.operador = valor.operador;
    filtro.orden = orden;
    filtro.anchoPx = valor.anchoPx && Number.isFinite(ancho) ? ancho : null;
    filtro.placeholder = valor.placeholder.trim();
    filtro.fuenteTipo = valor.fuenteTipo;
    filtro.fuenteRef = valor.fuenteRef.trim();
    filtro.fuenteValorCampo = valor.fuenteValorCampo.trim();
    filtro.fuenteTextoCampo = valor.fuenteTextoCampo.trim();
    filtro.valorPorDefecto = valor.valorPorDefecto.trim();
    filtro.dependerDeClave = valor.dependerDeClave;
    filtro.limpiarSiNoCoincide = valor.limpiarSiNoCoincide;
    filtro.visible = valor.visible;
    filtro.activo = valor.activo;

    // Nueva referencia para que el listado y el computed se actualicen en vivo.
    this.cambio.emit([...this.filtros()]);
  }

  /** Ordena por `orden`, renumera 1..n y emite la lista. */
  private renumerarLista(lista: ModuloFiltroBorrador[]): void {
    const ordenados = [...lista].sort(
      (a, b) => a.orden - b.orden || a.clave.localeCompare(b.clave)
    );
    ordenados.forEach((filtro, indice) => {
      filtro.orden = indice + 1;
    });

    const actual = this.modal();
    if (actual?.modo === 'editar') {
      this.form.controls.orden.setValue(actual.filtro.orden, { emitEvent: false });
      this.form.controls.dependerDeClave.setValue(actual.filtro.dependerDeClave, {
        emitEvent: false,
      });
    }

    this.cambio.emit(ordenados);
  }

  private esDescendiente(
    candidato: ModuloFiltroBorrador,
    ancestro: ModuloFiltroBorrador
  ): boolean {
    const visitados = new Set<string>();
    let actual: ModuloFiltroBorrador | undefined = candidato;

    while (actual?.dependerDeClave && !visitados.has(actual.clave)) {
      visitados.add(actual.clave);
      if (actual.dependerDeClave === ancestro.clave) return true;
      actual = this.filtros().find(
        (item) => item.clave === actual?.dependerDeClave
      );
    }

    return false;
  }
}
