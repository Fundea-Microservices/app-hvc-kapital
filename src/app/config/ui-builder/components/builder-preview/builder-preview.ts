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
  untracked,
} from '@angular/core';
import {
  UiBoton,
  UiConfigResuelta,
  UiCuerpo,
  UiEstadoCuerpo,
} from '../../../dynamic-ui/models/dynamic-ui.models';
import { DynamicUiService } from '../../../dynamic-ui/services/dynamic-ui.service';
import { DynamicBreadcrumbComponent } from '../../../dynamic-ui/components/dynamic-breadcrumb/dynamic-breadcrumb';
import { DynamicHeaderComponent } from '../../../dynamic-ui/components/dynamic-header/dynamic-header';
import { DynamicFiltersComponent } from '../../../dynamic-ui/components/dynamic-filters/dynamic-filters';
import { DynamicTableComponent } from '../../../dynamic-ui/components/dynamic-table/dynamic-table';

const LIMITE_PREVIEW = 5;

/**
 * Vista previa reactiva del borrador.
 *
 * Reutiliza los componentes reales del esqueleto (`dynamic-header`,
 * `dynamic-filters`, `dynamic-table`) y consulta en **solo lectura** los
 * `endpointDatos` de los cuerpos TABLA. No ejecuta acciones ni persiste nada.
 */
@Component({
  selector: 'app-builder-preview',
  standalone: true,
  imports: [
    DynamicBreadcrumbComponent,
    DynamicHeaderComponent,
    DynamicFiltersComponent,
    DynamicTableComponent,
  ],
  templateUrl: './builder-preview.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuilderPreviewComponent {
  private readonly uiService = inject(DynamicUiService);
  private readonly destroyRef = inject(DestroyRef);

  config = input<UiConfigResuelta | null>(null);
  activo = input(false);
  simularPermisos = input(false);
  /** Códigos de permiso con su estado de simulación (oculto = false). */
  permisosDisponibles = input<Array<{ codigo: string; visible: boolean }>>([]);

  alternarSimulacion = output<void>();
  alternarPermiso = output<string>();

  modo = signal<'desktop' | 'movil'>('desktop');
  estados = signal<Record<string, UiEstadoCuerpo>>({});
  valoresFiltros = signal<Record<string, unknown>>({});

  /** Timer de debounce para no golpear el endpoint en cada tecla. */
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private token = 0;

  readonly pantalla = computed(() => this.config()?.pantalla ?? null);
  readonly filtros = computed(() => this.config()?.filtros ?? []);
  readonly cuerpos = computed(() => this.config()?.cuerpos ?? []);

  readonly botonesCabecera = computed<UiBoton[]>(() =>
    [...(this.config()?.botones ?? [])]
      .filter((boton) => boton.ambito === 'CABECERA')
      .sort((a, b) => a.orden - b.orden)
  );

  readonly botonesFila = computed<UiBoton[]>(() =>
    [...(this.config()?.botones ?? [])]
      .filter((boton) => boton.ambito === 'FILA')
      .sort((a, b) => a.orden - b.orden)
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelar());

    effect(() => {
      const activo = this.activo();
      const config = this.config();
      const filtros = this.valoresFiltros();

      if (!activo || !config) return;

      untracked(() => this.programarCarga(config, filtros));
    });
  }

  estadoDe(cuerpo: UiCuerpo): UiEstadoCuerpo {
    return (
      this.estados()[cuerpo.id] ?? {
        filas: [],
        total: 0,
        pagina: 1,
        limite: LIMITE_PREVIEW,
        cargando: false,
        error: null,
      }
    );
  }

  alFiltrar(valores: Record<string, unknown>): void {
    this.valoresFiltros.set(valores);
  }

  alCambiarPagina(cuerpo: UiCuerpo, pagina: number): void {
    if (!this.config()) return;
    void this.cargarCuerpo(cuerpo, pagina);
  }

  alternarModo(): void {
    this.modo.update((modo) => (modo === 'desktop' ? 'movil' : 'desktop'));
  }

  permisoVisible(codigo: string): boolean {
    return this.permisosDisponibles().find((item) => item.codigo === codigo)?.visible ?? true;
  }

  // ── Carga de datos (solo lectura) ─────────────────────────────────────────

  private programarCarga(
    config: UiConfigResuelta,
    filtros: Record<string, unknown>
  ): void {
    this.cancelar();
    const token = ++this.token;

    this.temporizador = setTimeout(() => {
      if (token !== this.token) return;

      const cuerpos = config.cuerpos.filter(
        (cuerpo) =>
          cuerpo.tipo === 'TABLA' &&
          !!cuerpo.endpointDatos &&
          cuerpo.endpointDatos.trim().length > 1
      );

      this.estados.update((actual) => {
        const siguiente: Record<string, UiEstadoCuerpo> = {};
        for (const cuerpo of config.cuerpos) {
          siguiente[cuerpo.id] = actual[cuerpo.id] ?? {
            filas: [],
            total: 0,
            pagina: 1,
            limite: LIMITE_PREVIEW,
            cargando: false,
            error: null,
          };
        }
        return siguiente;
      });

      for (const cuerpo of cuerpos) {
        void this.cargarCuerpo(cuerpo, 1, filtros);
      }
    }, 500);
  }

  private async cargarCuerpo(
    cuerpo: UiCuerpo,
    pagina: number,
    filtros = this.valoresFiltros()
  ): Promise<void> {
    this.actualizar(cuerpo.id, { cargando: true, error: null, pagina });

    const resultado = await this.uiService.consultarFilas(
      cuerpo,
      filtros,
      pagina,
      LIMITE_PREVIEW
    );

    if (!resultado) {
      this.actualizar(cuerpo.id, {
        cargando: false,
        error: 'No fue posible consultar el endpoint de datos.',
      });
      return;
    }

    this.actualizar(cuerpo.id, {
      filas: resultado.filas,
      total: resultado.total,
      cargando: false,
      pagina,
    });
  }

  private actualizar(id: string, cambios: Partial<UiEstadoCuerpo>): void {
    this.estados.update((actual) => {
      const previo = actual[id];
      if (!previo) return actual;
      return { ...actual, [id]: { ...previo, ...cambios } };
    });
  }

  private cancelar(): void {
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    this.token += 1;
  }
}
