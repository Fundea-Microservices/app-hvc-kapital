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
import { AuthService } from '../../../../../services/auth/auth.service';
import { DynamicUiService } from '../../services/dynamic-ui.service';
import { DynamicBreadcrumbComponent } from '../dynamic-breadcrumb/dynamic-breadcrumb';
import { DynamicHeaderComponent } from '../dynamic-header/dynamic-header';
import { DynamicFiltersComponent } from '../dynamic-filters/dynamic-filters';
import { DynamicTableComponent } from '../dynamic-table/dynamic-table';
import { DynamicBodyHostComponent } from '../dynamic-body-host/dynamic-body-host';
import {
  UiAccion,
  UiBoton,
  UiColumna,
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
  private readonly authService = inject(AuthService);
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
  /** Valores de filtros globales (sin `cuerpoId`), indexados por `campoQuery`. */
  private readonly valoresGlobales = signal<Record<string, unknown>>({});
  /** Valores de filtros propios por cuerpo/pestaña. */
  private readonly valoresPorCuerpo = signal<Record<string, Record<string, unknown>>>({});
  estados = signal<Record<string, UiEstadoCuerpo>>({});
  /** Pestaña activa cuando el layout es `PESTANAS`. */
  pestanaActiva = signal<string | null>(null);

  readonly pantalla = computed(() => this.config()?.pantalla ?? null);
  readonly breadcrumb = computed(() => this.config()?.breadcrumb ?? []);
  readonly filtros = computed(() => this.config()?.filtros ?? []);
  readonly cuerpos = computed(() => this.config()?.cuerpos ?? []);

  /** Filtros visibles según la pestaña activa (o globales si no hay pestañas). */
  readonly filtrosVisibles = computed(() => {
    const activo = this.usaPestanasSeleccion() ? this.pestanaActiva() : null;
    return this.filtros().filter(
      (filtro) => !filtro.cuerpoId || filtro.cuerpoId === activo
    );
  });

  /** `true` si el layout muestra los cuerpos como pestañas. */
  readonly usaPestanas = computed(() => this.pantalla()?.layout === 'PESTANAS');

  /** Igual que `usaPestanas`, como método estable para los `computed`. */
  private usaPestanasSeleccion(): boolean {
    return this.pantalla()?.layout === 'PESTANAS';
  }

  /** Cuerpos ordenados por `orden`, usados como pestañas. */
  readonly cuerposPestanas = computed(() =>
    [...this.cuerpos()].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
  );

  readonly botonesCabecera = computed(() => {
    const enPestanas = this.usaPestanasSeleccion();
    const activo = this.pestanaActiva();
    return this.ordenarBotones(
      (this.config()?.botones ?? []).filter(
        (b) =>
          b.ambito === 'CABECERA' &&
          (!enPestanas || !b.cuerpoId || b.cuerpoId === activo)
      )
    );
  });

  readonly botonesFila = computed(() =>
    this.ordenarBotones(
      (this.config()?.botones ?? []).filter((b) => b.ambito === 'FILA')
    )
  );

  /** Botones de fila aplicables a un cuerpo: sin `cuerpoId` o de ese cuerpo. */
  botonesFilaDe(cuerpo: UiCuerpo): UiBoton[] {
    return this.botonesFila().filter(
      (boton) => !boton.cuerpoId || boton.cuerpoId === cuerpo.id
    );
  }

  private readonly accionesPorId = computed(
    () => new Map((this.config()?.acciones ?? []).map((a) => [a.id, a]))
  );

  private readonly accionesAlternar = computed(() =>
    (this.config()?.acciones ?? []).filter(
      (accion) => accion.tipo === 'ALTERNAR_ESTADO'
    )
  );

  private versionMenusVista = 0;

  constructor() {
    effect(() => {
      const codigo = this.codigo();
      const menuId = this.menuId();

      untracked(() => void this.cargar(codigo, menuId));
    });

    // Si se actualiza un menú (etiqueta, ruta, estado), refrescar la pantalla
    // actual para que el breadcrumb y el shell reflejen el cambio en caliente.
    effect(() => {
      const version = this.authService.menuVersion();
      if (version === this.versionMenusVista) return;
      this.versionMenusVista = version;
      untracked(() => {
        this.uiService.invalidarCache();
        void this.cargar(this.codigo(), this.menuId());
      });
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
      const pestanas = this.cuerposPestanas();
      const actual = this.pestanaActiva();
      if (!actual || !pestanas.some((cuerpo) => cuerpo.id === actual)) {
        this.pestanaActiva.set(pestanas[0]?.id ?? null);
      }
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

  /** Recarga los datos de los cuerpos TABLA sin volver a resolver la configuración. */
  async recargar(): Promise<void> {
    await this.recargarCuerpos();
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
      this.valoresParaCuerpo(cuerpo.id),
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

  /** Valores de filtros que aplican a un cuerpo: globales + los del cuerpo. */
  private valoresParaCuerpo(cuerpoId: string): Record<string, unknown> {
    const propios = this.usaPestanasSeleccion()
      ? (this.valoresPorCuerpo()[cuerpoId] ?? {})
      : (this.valoresPorCuerpo()[''] ?? {});
    return { ...this.valoresGlobales(), ...propios };
  }

  alCambiarFiltros(valores: Record<string, unknown>): void {
    this.valoresFiltros.set(valores);

    const scopeId = this.usaPestanasSeleccion() ? (this.pestanaActiva() ?? '') : '';
    // Solo los filtros visibles en el contexto actual: dos pestañas pueden
    // compartir `campoQuery` (p. ej. BUSCAR_MENUS y BUSCAR_SUBMENUS).
    const filtrosVisibles = this.filtrosVisibles();
    const globales: Record<string, unknown> = {};
    const propios: Record<string, unknown> = {};
    for (const [campo, valor] of Object.entries(valores)) {
      const filtro = filtrosVisibles.find((item) => item.campoQuery === campo);
      if (filtro?.cuerpoId) propios[campo] = valor;
      else globales[campo] = valor;
    }

    this.valoresGlobales.set(globales);
    this.valoresPorCuerpo.update((mapa) => ({ ...mapa, [scopeId]: propios }));

    const hayGlobales = this.filtros().some((filtro) => !filtro.cuerpoId);
    for (const cuerpo of this.cuerpos()) {
      if (cuerpo.tipo !== 'TABLA') continue;
      // Un filtro propio de un cuerpo recarga solo ese cuerpo (si no hay globales).
      if (
        !hayGlobales &&
        this.usaPestanasSeleccion() &&
        cuerpo.id !== this.pestanaActiva()
      ) {
        continue;
      }
      void this.cargarCuerpo(cuerpo, 1);
    }
  }

  alCambiarPagina(cuerpo: UiCuerpo, pagina: number): void {
    void this.cargarCuerpo(cuerpo, pagina);
  }

  seleccionarPestana(cuerpo: UiCuerpo): void {
    this.pestanaActiva.set(cuerpo.id);
  }

  // ── Acciones ──────────────────────────────────────────────────────────────

  alAccionCabecera(boton: UiBoton): void {
    this.despachar(boton);
  }

  alAccionFila(evento: { boton: UiBoton; fila: UiFila; cuerpo: UiCuerpo }): void {
    this.despachar(evento.boton, evento.fila, evento.cuerpo);
  }

  alAlternar(evento: {
    columna: UiColumna;
    fila: UiFila;
    activo: boolean;
    cuerpo: UiCuerpo;
  }): void {
    const accion = this.accionAlternarPara(evento.columna);
    if (!accion) {
      this.toastr.info(
        'No hay una acción ALTERNAR_ESTADO configurada para esta pantalla.',
        'Sin acción'
      );
      return;
    }

    const campo = this.campoEstado(accion, evento.columna);
    void this.ejecutar(
      accion,
      evento.fila,
      evento.cuerpo,
      this.cuerpoAlternar(accion, evento.fila, campo, evento.activo)
    );
  }

  /**
   * Body de un switch: parte de los campos `conservar` de la fila (necesario
   * para endpoints PUT que exigen el objeto completo) y aplica el nuevo estado.
   */
  private cuerpoAlternar(
    accion: UiAccion,
    fila: UiFila | undefined,
    campo: string,
    activo: boolean
  ): Record<string, unknown> {
    const body: Record<string, unknown> = {};
    const config = this.configuracionAccion(accion);
    const conservar = config?.['conservar'];

    if (fila && Array.isArray(conservar)) {
      for (const ruta of conservar) {
        if (typeof ruta !== 'string' || !ruta.trim()) continue;
        const valor = this.valorRuta(fila, ruta.trim());
        if (valor !== undefined) body[ruta.trim()] = valor;
      }
    }

    body[campo] = activo;
    return body;
  }

  private configuracionAccion(accion: UiAccion): Record<string, unknown> | null {
    if (!accion.parametrosJson) return null;
    try {
      const config = JSON.parse(accion.parametrosJson);
      return config && typeof config === 'object' ? config : null;
    } catch {
      return null;
    }
  }

  private valorRuta(origen: unknown, ruta: string): unknown {
    let actual: unknown = origen;
    for (const parte of ruta.split('.')) {
      if (actual === null || actual === undefined) return undefined;
      actual = (actual as Record<string, unknown>)[parte];
    }
    return actual;
  }

  /**
   * Elige la acción ALTERNAR_ESTADO según la columna del switch.
   *
   * `parametrosJson` admite `{"campo":"requires_auth"}` (o `campoEstado`)
   * para declarar qué campo de la fila alterna esa acción. Sin configuración
   * explícita se usa `columna.campoCodigo` o `activo`.
   */
  private accionAlternarPara(columna?: UiColumna): UiAccion | null {
    const acciones = this.accionesAlternar();
    if (acciones.length === 0) return null;

    const campoCol = (columna?.campoCodigo || '').trim();
    if (campoCol) {
      const porConfiguracion = acciones.find(
        (accion) => this.campoConfigurado(accion) === campoCol
      );
      if (porConfiguracion) return porConfiguracion;

      if (campoCol === 'activo') {
        const sinConfiguracion = acciones.find(
          (accion) => !this.campoConfigurado(accion)
        );
        if (sinConfiguracion) return sinConfiguracion;
      }
    }

    if (acciones.length === 1) {
      const unica = acciones[0];
      const configurado = this.campoConfigurado(unica);
      if (!configurado || !campoCol || configurado === campoCol) return unica;
    }

    return null;
  }

  private campoConfigurado(accion: UiAccion): string | null {
    if (!accion.parametrosJson) return null;
    try {
      const config = JSON.parse(accion.parametrosJson);
      const campo = config?.['campo'] ?? config?.['campoEstado'];
      return typeof campo === 'string' && campo.trim() ? campo.trim() : null;
    } catch {
      return null;
    }
  }

  private campoEstado(accion: UiAccion, columna?: UiColumna): string {
    const configurado = this.campoConfigurado(accion);
    if (configurado) return configurado;
    const campoCol = (columna?.campoCodigo || '').trim();
    return campoCol || 'activo';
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
    cuerpo?: UiCuerpo,
    bodyOverride?: unknown
  ): Promise<void> {
    const body = bodyOverride ?? this.cuerpoAccion(accion, fila);

    try {
      await this.uiService.ejecutarAccion(accion, fila, body, cuerpo?.campoIdFila);
      this.toastr.success(
        accion.descripcion || 'Acción ejecutada correctamente',
        'Éxito'
      );
      this.refrescarTrasMenu(accion);
      await this.recargarCuerpos();
    } catch (error: any) {
      const manejado = this.autorizacionService.handleError428(error, {
        endpoint: this.uiService.rutaRelativaAccion(accion),
        metodoHttp: accion.metodoHttp || 'POST',
        body,
        params: this.paramsAccion(accion, fila, cuerpo),
        onSuccess: () => {
          this.refrescarTrasMenu(accion);
          void this.recargarCuerpos();
        },
      });

      if (manejado) return;

      const raw = error?.error?.message;
      this.toastr.error(
        Array.isArray(raw) ? raw.join('\n') : raw || 'No se pudo ejecutar la acción.',
        'Error'
      );
    }
  }

  /** Body enviado al endpoint de la acción; ALTERNAR_ESTADO invierte su campo. */
  private cuerpoAccion(accion: UiAccion, fila?: UiFila): unknown {
    if (accion.tipo === 'ALTERNAR_ESTADO' && fila) {
      const campo = this.campoEstado(accion);
      const actual = this.valorRuta(fila, campo);
      return this.cuerpoAlternar(accion, fila, campo, !actual);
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

  /** Tras mutar menús, renueva el sidebar y la caché de configuración UI. */
  private refrescarTrasMenu(accion: UiAccion): void {
    if (!accion.endpoint?.includes('/auth/menus')) return;
    this.uiService.invalidarCache();
    void this.authService.refrescarAccesosActuales();
  }

  private ordenarBotones(botones: UiBoton[]): UiBoton[] {
    return [...botones].sort((a, b) => a.orden - b.orden);
  }
}
