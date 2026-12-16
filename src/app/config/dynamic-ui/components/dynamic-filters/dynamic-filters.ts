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
 * - Respeta la cascada `dependerDeFiltroId`: el hijo se habilita cuando el
 *   padre tiene valor y sus opciones se recargan al cambiar el padre.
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

  /** Valores por `campoQuery`; sólo se incluyen los no vacíos. */
  cambio = output<Record<string, unknown>>();

  valores = signal<Record<string, unknown>>({});
  opciones = signal<Record<string, UiOpcionFiltro[]>>({});
  cargando = signal<Record<string, boolean>>({});

  /** Sólo se muestran filtros cuyo padre (si existe) ya tiene valor. */
  visibles = computed<UiFiltro[]>(() => {
    const valores = this.valores();
    return this.filtros().filter((filtro) => this.padreConValor(filtro, valores));
  });

  /** Firma de la configuración ya inicializada (evita reiniciar por identidad). */
  private firmaInicializada = '';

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
          f.dependerDeFiltroId,
          f.valorPorDefecto,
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
  textoVacio(filtro: UiFiltro): string {
    if (filtro.fuenteTipo === 'MODULO') return 'Todos los Módulos';
    if (filtro.fuenteTipo === 'FUNCIONALIDAD') return 'Todas las Funcionalidades';
    return filtro.etiqueta;
  }

  habilitado(filtro: UiFiltro): boolean {
    return this.padreConValor(filtro, this.valores());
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
    this.alCambiar(filtro, rango);
  }

  alCambiar(filtro: UiFiltro, valor: unknown): void {
    const valores = { ...this.valores(), [filtro.codigo]: valor };

    // Cascada: los hijos se limpian y recargan sus opciones.
    for (const hijo of this.hijosDe(filtro.id)) {
      valores[hijo.codigo] = '';
      void this.cargarOpciones(hijo, valores);
    }

    this.valores.set(valores);
    this.emitir(valores);
  }

  limpiar(): void {
    const valores: Record<string, unknown> = {};
    for (const filtro of this.filtros()) {
      valores[filtro.codigo] = '';
    }
    this.valores.set(valores);

    for (const filtro of this.filtros()) {
      if (!filtro.dependerDeFiltroId) void this.cargarOpciones(filtro, valores);
    }

    this.emitir(valores);
  }

  hayValores(): boolean {
    return Object.values(this.valores()).some((valor) => {
      if (Array.isArray(valor)) return valor.length > 0;
      return valor !== undefined && valor !== null && valor !== '';
    });
  }

  // ── Internos ──────────────────────────────────────────────────────────────

  private async inicializar(filtros: UiFiltro[]): Promise<void> {
    const valores: Record<string, unknown> = {};
    for (const filtro of filtros) {
      valores[filtro.codigo] = filtro.valorPorDefecto ?? '';
    }

    this.valores.set(valores);
    this.opciones.set({});

    for (const filtro of filtros) {
      if (!filtro.dependerDeFiltroId) {
        await this.cargarOpciones(filtro, valores);
      }
    }

    this.emitir(valores);
  }

  private async cargarOpciones(
    filtro: UiFiltro,
    valores: Record<string, unknown>
  ): Promise<void> {
    if (filtro.tipoControl !== 'SELECT' && filtro.tipoControl !== 'SELECT_MULTIPLE') {
      return;
    }

    this.cargando.update((mapa) => ({ ...mapa, [filtro.codigo]: true }));
    const opciones = await this.uiService.cargarOpciones(
      filtro,
      this.filtros(),
      valores
    );

    this.opciones.update((mapa) => ({ ...mapa, [filtro.codigo]: opciones }));
    this.cargando.update((mapa) => ({ ...mapa, [filtro.codigo]: false }));
  }

  private padreConValor(
    filtro: UiFiltro,
    valores: Record<string, unknown>
  ): boolean {
    if (!filtro.dependerDeFiltroId) return true;
    const padre = this.filtros().find((f) => f.id === filtro.dependerDeFiltroId);
    if (!padre) return true;
    const valor = valores[padre.codigo];
    return valor !== undefined && valor !== null && valor !== '';
  }

  private hijosDe(filtroId: string): UiFiltro[] {
    return this.filtros().filter((f) => f.dependerDeFiltroId === filtroId);
  }

  private emitir(valores: Record<string, unknown>): void {
    const salida: Record<string, unknown> = {};

    for (const filtro of this.visibles()) {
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
