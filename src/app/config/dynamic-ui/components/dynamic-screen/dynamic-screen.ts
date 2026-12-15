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
import { ToastrService } from 'ngx-toastr';
import { AutorizacionService } from '../../../../../services/auth/autorizacion.service';
import { DynamicUiService } from '../../services/dynamic-ui.service';
import { DynamicBreadcrumbComponent } from '../dynamic-breadcrumb/dynamic-breadcrumb';
import { DynamicHeaderComponent } from '../dynamic-header/dynamic-header';
import { DynamicFiltersComponent } from '../dynamic-filters/dynamic-filters';
import { DynamicTableComponent } from '../dynamic-table/dynamic-table';
import { DynamicBodyHostComponent } from '../dynamic-body-host/dynamic-body-host';
import {
  UiAccion,
  UiBoton,
  UiConfigResuelta,
  UiCuerpo,
  UiEstadoCuerpo,
  UiEventoAccion,
  UiFila,
} from '../../models/dynamic-ui.models';

const LIMITE_DEFECTO = 10;

/**
 * Esqueleto de una vista dinámica gobernada por base de datos.
 *
 * Responsabilidades:
 *  1. Resolver la pantalla (`por-codigo` o `por-menu`) con caché ETag.
 *  2. Orquestar cabecera, filtros y cuerpos (TABLA / COMPONENTE).
 *  3. Consultar los datos de cada cuerpo TABLA y paginar.
 *  4. Despachar acciones: ejecución directa (con flujo 428 reutilizando
 *     `AutorizacionService.handleError428`) o delegación al host vía
 *     `accionDelegada` cuando la acción es de cliente (ABRIR_MODAL, NAVEGAR,
 *     CAMBIAR_CUERPO, DESCARGAR).
 */
@Component({
  selector: 'app-dynamic-screen',
  standalone: true,
  imports: [
    DynamicBreadcrumbComponent,
    DynamicHeaderComponent,
    DynamicFiltersComponent,
    DynamicTableComponent,
    DynamicBodyHostComponent,
  ],
  templateUrl: './dynamic-screen.html',
  styleUrl: './dynamic-screen.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicScreenComponent {
  private readonly uiService = inject(DynamicUiService);
  private readonly autorizacionService = inject(AutorizacionService);
  private readonly toastr = inject(ToastrService);

  /** Código de pantalla (`ui.UiPantalla.codigo`). */
  codigo = input<string | null>(null);
  /** Alternativa: UUID del menú asociado. */
  menuId = input<string | null>(null);

  /** Acciones que requieren lógica de la página (modales, navegación, etc.). */
  accionDelegada = output<UiEventoAccion>();

  config = signal<UiConfigResuelta | null>(null);
  cargando = signal(false);
  error = signal<string | null>(null);

  valoresFiltros = signal<Record<string, unknown>>({});
  estados = signal<Record<string, UiEstadoCuerpo>>({});

  readonly pantalla = computed(() => this.config()?.pantalla ?? null);
  readonly breadcrumb = computed(() => this.config()?.breadcrumb ?? []);
  readonly filtros = computed(() => this.config()?.filtros ?? []);
  readonly cuerpos = computed(() => this.config()?.cuerpos ?? []);

  readonly botonesCabecera = computed(() =>
    this.ordenarBotones(
      (this.config()?.botones ?? []).filter((b) => b.ambito === 'CABECERA')
    )
  );

  readonly botonesFila = computed(() =>
    this.ordenarBotones(
      (this.config()?.botones ?? []).filter((b) => b.ambito === 'FILA')
    )
  );

  private readonly accionesPorId = computed(
    () => new Map((this.config()?.acciones ?? []).map((a) => [a.id, a]))
  );

  private readonly accionAlternar = computed(
    () =>
      (this.config()?.acciones ?? []).find(
        (accion) => accion.tipo === 'ALTERNAR_ESTADO'
      ) ?? null
  );

  constructor() {
    effect(() => {
      const codigo = this.codigo();
      const menuId = this.menuId();

      untracked(() => void this.cargar(codigo, menuId));
    });
  }

  // ── Resolución de la pantalla ─────────────────────────────────────────────

  async cargar(codigo: string | null, menuId: string | null): Promise<void> {
    if (!codigo && !menuId) {
      this.config.set(null);
      this.error.set('No se indicó un código de pantalla ni un menú.');
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    try {
      const config = codigo
        ? await this.uiService.resolverPorCodigo(codigo)
        : await this.uiService.resolverPorMenu(menuId!);

      if (!config) {
        this.config.set(null);
        this.error.set(
          'No fue posible resolver la configuración de la pantalla. Verifique que esté activa y que tenga permisos.'
        );
        return;
      }

      this.config.set(config);
      this.inicializarEstados(config);
      await this.recargarCuerpos();
    } finally {
      this.cargando.set(false);
    }
  }

  /** Fuerza una nueva resolución (ignora la caché local de configuración). */
  async refrescar(): Promise<void> {
    this.uiService.invalidarCache();
    await this.cargar(this.codigo(), this.menuId());
  }

  // ── Datos por cuerpo ──────────────────────────────────────────────────────

  estadoDe(cuerpo: UiCuerpo): UiEstadoCuerpo {
    return (
      this.estados()[cuerpo.id] ?? {
        filas: [],
        total: 0,
        pagina: 1,
        limite: LIMITE_DEFECTO,
        cargando: false,
        error: null,
      }
    );
  }

  private inicializarEstados(config: UiConfigResuelta): void {
    const estados: Record<string, UiEstadoCuerpo> = {};
    for (const cuerpo of config.cuerpos) {
      estados[cuerpo.id] = {
        filas: [],
        total: 0,
        pagina: 1,
        limite: LIMITE_DEFECTO,
        cargando: cuerpo.tipo === 'TABLA',
        error: null,
      };
    }
    this.estados.set(estados);
  }

  private async recargarCuerpos(): Promise<void> {
    const cuerpos = this.config()?.cuerpos ?? [];
    await Promise.all(
      cuerpos
        .filter((cuerpo) => cuerpo.tipo === 'TABLA')
        .map((cuerpo) => this.cargarCuerpo(cuerpo, 1))
    );
  }

  private async cargarCuerpo(cuerpo: UiCuerpo, pagina: number): Promise<void> {
    const estado = this.estadoDe(cuerpo);
    this.actualizarEstado(cuerpo.id, {
      cargando: true,
      error: null,
      pagina,
    });

    const resultado = await this.uiService.consultarFilas(
      cuerpo,
      this.valoresFiltros(),
      pagina,
      estado.limite
    );

    if (!resultado) {
      this.actualizarEstado(cuerpo.id, {
        cargando: false,
        error: 'No fue posible obtener los datos.',
      });
      return;
    }

    this.actualizarEstado(cuerpo.id, {
      filas: resultado.filas,
      total: resultado.total,
      pagina,
      cargando: false,
    });
  }

  private actualizarEstado(
    cuerpoId: string,
    cambios: Partial<UiEstadoCuerpo>
  ): void {
    this.estados.update((estados) => {
      const actual = estados[cuerpoId];
      if (!actual) return estados;
      return { ...estados, [cuerpoId]: { ...actual, ...cambios } };
    });
  }

  // ── Filtros y paginación ──────────────────────────────────────────────────

  alCambiarFiltros(valores: Record<string, unknown>): void {
    this.valoresFiltros.set(valores);
    for (const cuerpo of this.cuerpos()) {
      if (cuerpo.tipo === 'TABLA') void this.cargarCuerpo(cuerpo, 1);
    }
  }

  alCambiarPagina(cuerpo: UiCuerpo, pagina: number): void {
    void this.cargarCuerpo(cuerpo, pagina);
  }

  // ── Acciones ──────────────────────────────────────────────────────────────

  alAccionCabecera(boton: UiBoton): void {
    this.despachar(boton);
  }

  alAccionFila(evento: { boton: UiBoton; fila: UiFila; cuerpo: UiCuerpo }): void {
    this.despachar(evento.boton, evento.fila, evento.cuerpo);
  }

  alAlternar(evento: { fila: UiFila; activo: boolean; cuerpo: UiCuerpo }): void {
    const accion = this.accionAlternar();
    if (!accion) {
      this.toastr.info(
        'No hay una acción ALTERNAR_ESTADO configurada para esta pantalla.',
        'Sin acción'
      );
      return;
    }

    void this.ejecutar(accion, evento.fila, evento.cuerpo);
  }

  private despachar(boton: UiBoton, fila?: UiFila, cuerpo?: UiCuerpo): void {
    const accion = this.accionesPorId().get(boton.accionId);
    if (!accion) {
      this.toastr.error(
        `El botón "${boton.codigo}" apunta a una acción inexistente.`,
        'Configuración inválida'
      );
      return;
    }

    const delegadas: Array<UiAccion['tipo']> = [
      'ABRIR_MODAL',
      'NAVEGAR',
      'CAMBIAR_CUERPO',
      'DESCARGAR',
    ];

    if (accion.ejecucion === 'CLIENTE' || delegadas.includes(accion.tipo)) {
      this.accionDelegada.emit({ accion, fila, cuerpo: cuerpo ?? this.cuerpos()[0] });
      return;
    }

    if (accion.requiereConfirmacion) {
      const titulo = accion.confirmacionTitulo || 'Confirmar acción';
      const texto = accion.confirmacionTexto || `¿Desea ejecutar ${accion.codigo}?`;
      if (!window.confirm(`${titulo}\n\n${texto}`)) return;
    }

    void this.ejecutar(accion, fila, cuerpo);
  }

  private async ejecutar(
    accion: UiAccion,
    fila?: UiFila,
    cuerpo?: UiCuerpo
  ): Promise<void> {
    const body = this.cuerpoAccion(accion, fila);

    try {
      await this.uiService.ejecutarAccion(accion, fila, body, cuerpo?.campoIdFila);
      this.toastr.success(
        accion.descripcion || 'Acción ejecutada correctamente',
        'Éxito'
      );
      await this.recargarCuerpos();
    } catch (error: any) {
      const manejado = this.autorizacionService.handleError428(error, {
        endpoint: this.uiService.rutaRelativaAccion(accion),
        metodoHttp: accion.metodoHttp || 'POST',
        body,
        params: this.paramsAccion(accion, fila, cuerpo),
        onSuccess: () => void this.recargarCuerpos(),
      });

      if (manejado) return;

      const raw = error?.error?.message;
      this.toastr.error(
        Array.isArray(raw) ? raw.join('\n') : raw || 'No se pudo ejecutar la acción.',
        'Error'
      );
    }
  }

  /** Body enviado al endpoint de la acción; ALTERNAR_ESTADO invierte `activo`. */
  private cuerpoAccion(accion: UiAccion, fila?: UiFila): unknown {
    if (accion.tipo === 'ALTERNAR_ESTADO' && fila) {
      return { activo: !fila['activo'] };
    }

    if (!accion.parametrosJson) return undefined;

    try {
      return JSON.parse(accion.parametrosJson);
    } catch {
      return undefined;
    }
  }

  private paramsAccion(
    accion: UiAccion,
    fila?: UiFila,
    cuerpo?: UiCuerpo
  ): Record<string, string> | undefined {
    if (!accion.endpoint?.includes(':id') || !fila) return undefined;

    const campo = (cuerpo?.campoIdFila || '').trim() || 'id';
    const id = fila[campo];
    return id ? { id: String(id) } : undefined;
  }

  private ordenarBotones(botones: UiBoton[]): UiBoton[] {
    return [...botones].sort((a, b) => a.orden - b.orden);
  }
}
