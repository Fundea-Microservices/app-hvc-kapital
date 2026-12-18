import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DynamicUiService } from '../../services/dynamic-ui.service';
import { UiFiltro, UiOpcionFiltro } from '../../models/dynamic-ui.models';

/**
 * Barra de filtros gobernada por `ui.UiFiltro`.
 *
 * - Carga las opciones de cada `SELECT` desde `fuenteTipo`/`fuenteRef`.
 * - Los filtros dependientes permanecen visibles y habilitados: al iniciar
 *   cargan todas sus opciones y, cuando el padre cambia, las recargan
 *   enviando el valor del padre con la `campoQuery` de este.
 * - `limpiarSiNoCoincide` decide si el hijo conserva su valor cuando deja de
 *   existir en las nuevas opciones (true = solo conserva si sigue existiendo).
 * - Emite los valores indexados por `campoQuery`, listos para el endpoint
 *   de datos del cuerpo.
 */
@Component({
  selector: 'app-dynamic-filters',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './dynamic-filters.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicFiltersComponent {
  private readonly uiService = inject(DynamicUiService);

  filtros = input<UiFiltro[]>([]);
  /** Cuerpo/pestaña activa: muestra filtros globales y los de ese cuerpo. */
  cuerpoActivoId = input<string | null>(null);

  /** Valores por `campoQuery`; sólo se incluyen los no vacíos. */
  cambio = output<Record<string, unknown>>();

  /** Filtros visibles: sin `cuerpoId` (globales) o del cuerpo activo. */
  readonly filtrosVisibles = computed(() =>
    this.filtros().filter(
      (filtro) => !filtro.cuerpoId || filtro.cuerpoId === this.cuerpoActivoId()
    )
  );

  valores = signal<Record<string, unknown>>({});
  opciones = signal<Record<string, UiOpcionFiltro[]>>({});
  cargando = signal<Record<string, boolean>>({});

  /** Firma de la configuración ya inicializada (evita reiniciar por identidad). */
  private firmaInicializada = '';

  /** Token por filtro para descartar respuestas de opciones obsoletas. */
  private readonly solicitudes = new Map<string, number>();

  /** Secuencia global de cambios para no emitir estados viejos. */
  private cambioSeq = 0;

  constructor() {
    effect(() => {
      const lista = this.filtros();
      const firma = JSON.stringify(
        lista.map((f) => [
          f.id,
          f.codigo,
          f.tipoControl,
          f.fuenteTipo,
          f.fuenteRef,
          f.fuenteValorCampo,
          f.fuenteTextoCampo,
          f.dependerDeFiltroId,
          f.valorPorDefecto,
          f.limpiarSiNoCoincide,
        ])
      );

      // La vista previa recalcula el arreglo en cada tecla; solo se
      // reinicializa cuando la configuración de filtros cambia de verdad.
      if (firma === this.firmaInicializada) return;
      this.firmaInicializada = firma;

      untracked(() => void this.inicializar(lista));
    });
  }

  /** Etiqueta del control; admite tooltip nativo vía placeholder. */
  opcionesDe(filtro: UiFiltro): UiOpcionFiltro[] {
    return this.opciones()[filtro.codigo] ?? [];
  }

  cargandoDe(filtro: UiFiltro): boolean {
    return this.cargando()[filtro.codigo] === true;
  }

  /**
   * Texto de la opción vacía de un `SELECT`.
   *
   * Los filtros de `MODULO` y `FUNCIONALIDAD` sin referencia listan todo el
   * catálogo, así que la opción vacía lo dice explícitamente.
   */
  /** `true` si el filtro depende de otro que aún no tiene valor. */
  padreSinValor(filtro: UiFiltro): boolean {
    if (!filtro.dependerDeFiltroId) return false;
    const padre = this.filtros().find((f) => f.id === filtro.dependerDeFiltroId);
    if (!padre) return false;
    const valor = this.valores()[padre.codigo];
    return (
      valor === undefined ||
      valor === null ||
      valor === '' ||
      (Array.isArray(valor) && valor.length === 0)
    );
  }

  textoVacio(filtro: UiFiltro): string {
    if (filtro.fuenteTipo === 'MODULO') return 'Todos los Módulos';
    if (filtro.fuenteTipo === 'FUNCIONALIDAD') return 'Todas las Funcionalidades';
    return filtro.etiqueta;
  }

  valorDe(filtro: UiFiltro): string {
    return String(this.valores()[filtro.codigo] ?? '');
  }

  valoresMultiples(filtro: UiFiltro): string[] {
    const valor = this.valores()[filtro.codigo];
    return Array.isArray(valor) ? valor.map((v) => String(v)) : [];
  }

  /** Valores de un `<select multiple>`. */
  seleccionados(elemento: HTMLSelectElement): string[] {
    return Array.from(elemento.selectedOptions).map((opcion) => opcion.value);
  }

  /** Par [desde, hasta] de un filtro RANGO_FECHA. */
  rangoDe(filtro: UiFiltro): [string, string] {
    const valor = this.valores()[filtro.codigo];
    if (!Array.isArray(valor)) return ['', ''];
    return [String(valor[0] ?? ''), String(valor[1] ?? '')];
  }

  alCambiarRango(filtro: UiFiltro, indice: 0 | 1, valor: string): void {
    const rango = this.rangoDe(filtro);
    rango[indice] = valor;
    void this.alCambiar(filtro, rango);
  }

  async alCambiar(filtro: UiFiltro, valor: unknown): Promise<void> {
    const secuencia = ++this.cambioSeq;
    const valores = { ...this.valores(), [filtro.codigo]: valor };
    this.valores.set(valores);

    await this.actualizarDependientes(filtro, valores);
    if (secuencia !== this.cambioSeq) return;

    this.valores.set({ ...valores });
    this.emitir(valores);
  }

  limpiar(): void {
    this.cambioSeq += 1;

    const visibles = this.filtrosVisibles();
    const valores = { ...this.valores() };
    for (const filtro of visibles) {
      valores[filtro.codigo] = '';
    }

    this.valores.set(valores);
    this.opciones.update((mapa) => {
      const copia = { ...mapa };
      for (const filtro of visibles) delete copia[filtro.codigo];
      return copia;
    });
    for (const filtro of visibles) this.solicitudes.delete(filtro.codigo);

    for (const filtro of visibles) {
      void this.cargarOpciones(filtro, valores);
    }

    this.emitir(valores);
  }

  hayValores(): boolean {
    const valores = this.valores();
    return this.filtrosVisibles().some((filtro) => {
      const valor = valores[filtro.codigo];
      if (Array.isArray(valor)) return valor.length > 0;
      return valor !== undefined && valor !== null && valor !== '';
    });
  }

  // ── Internos ──────────────────────────────────────────────────────────────

  private async inicializar(filtros: UiFiltro[]): Promise<void> {
    const secuencia = ++this.cambioSeq;

    const valores: Record<string, unknown> = {};
    for (const filtro of filtros) {
      valores[filtro.codigo] = filtro.valorPorDefecto ?? '';
    }

    this.valores.set(valores);
    this.opciones.set({});
    this.solicitudes.clear();

    // Todos los filtros (incluidos los dependientes) cargan sus opciones; los
    // hijos reciben el valor por defecto del padre si lo tuviera.
    await Promise.all(
      filtros.map((filtro) => this.cargarOpciones(filtro, valores))
    );

    if (secuencia !== this.cambioSeq) return;
    this.emitir(valores);
  }

  /**
   * Recarga las opciones de los hijos directos y decide si conservan su valor.
   *
   * - `limpiarSiNoCoincide = true`: conserva el valor solo si sigue existiendo
   *   en las nuevas opciones (en multiselección descarta los ausentes).
   * - `limpiarSiNoCoincide = false`: conserva el valor aunque no exista.
   *
   * La actualización es recursiva para cascadas de más de dos niveles.
   */
  private async actualizarDependientes(
    padre: UiFiltro,
    valores: Record<string, unknown>
  ): Promise<void> {
    for (const hijo of this.hijosDe(padre.id)) {
      const valorPrevio = valores[hijo.codigo];
      const opciones = await this.cargarOpciones(hijo, valores);
      if (!opciones) continue;

      if (hijo.limpiarSiNoCoincide) {
        valores[hijo.codigo] = this.conservarSiExiste(valorPrevio, opciones);
      }

      await this.actualizarDependientes(hijo, valores);
    }
  }

  private conservarSiExiste(
    valor: unknown,
    opciones: UiOpcionFiltro[]
  ): unknown {
    if (valor === undefined || valor === null || valor === '') return valor;

    const disponibles = new Set(opciones.map((opcion) => opcion.valor));

    if (Array.isArray(valor)) {
      const vigentes = valor
        .map((item) => String(item))
        .filter((item) => disponibles.has(item));
      return vigentes.length > 0 ? vigentes : '';
    }

    return disponibles.has(String(valor)) ? valor : '';
  }

  private async cargarOpciones(
    filtro: UiFiltro,
    valores: Record<string, unknown>
  ): Promise<UiOpcionFiltro[] | null> {
    if (filtro.tipoControl !== 'SELECT' && filtro.tipoControl !== 'SELECT_MULTIPLE') {
      return [];
    }

    const secuencia = (this.solicitudes.get(filtro.codigo) ?? 0) + 1;
    this.solicitudes.set(filtro.codigo, secuencia);

    this.cargando.update((mapa) => ({ ...mapa, [filtro.codigo]: true }));
    const opciones = await this.uiService.cargarOpciones(
      filtro,
      this.filtros(),
      valores
    );

    // Una respuesta vieja no debe pisar las opciones de una selección más reciente.
    if (this.solicitudes.get(filtro.codigo) !== secuencia) return null;

    this.opciones.update((mapa) => ({ ...mapa, [filtro.codigo]: opciones }));
    this.cargando.update((mapa) => ({ ...mapa, [filtro.codigo]: false }));
    return opciones;
  }

  private hijosDe(filtroId: string): UiFiltro[] {
    return this.filtros().filter((f) => f.dependerDeFiltroId === filtroId);
  }

  private emitir(valores: Record<string, unknown>): void {
    const salida: Record<string, unknown> = {};

    for (const filtro of this.filtrosVisibles()) {
      const valor = valores[filtro.codigo];
      if (valor === undefined || valor === null || valor === '') continue;
      if (Array.isArray(valor) && valor.length === 0) continue;

      if (filtro.tipoControl === 'RANGO_FECHA' && Array.isArray(valor)) {
        const [desde, hasta] = valor.map((v) => String(v || ''));
        if (desde || hasta) salida[filtro.campoQuery] = `${desde},${hasta}`;
        continue;
      }

      salida[filtro.campoQuery] = valor;
    }

    this.cambio.emit(salida);
  }
}
