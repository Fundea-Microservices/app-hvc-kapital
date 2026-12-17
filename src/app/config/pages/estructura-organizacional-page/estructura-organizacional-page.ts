import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ToastrService } from 'ngx-toastr';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { UpsertPuestoOrganizacionalComponent } from '../../components/upsert-puesto-organizacional/upsert-puesto-organizacional';
import { OrganigramaCanvasComponent } from '../../components/organigrama-canvas/organigrama-canvas';
import { ModalAutorizacionComponent } from '../../../auth/components/modal-autorizacion/modal-autorizacion';
import type { CatalogoOpcionDto } from '../../../../interfaces/catalogos';
import {
  ActualizarOpcionesPuestoRequest,
  CampoFormularioPuesto,
  CrearPuestoOrganizacionalRequest,
  OrganigramaNodoDto,
  PuestoOrganizacionalDto,
  TIPO_LINEA_PUNTEADA,
} from '../../../../interfaces/estructura-organizacional';
import { IPagination } from '../../../../interfaces/shared';
import { CatalogoService } from '../../../../services/auth/catalogo.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { AuthService } from '../../../../services/auth/auth.service';
import { EstructuraOrganizacionalService } from '../../../../services/config/estructura-organizacional.service';
import { UiCuerpo } from '../../dynamic-ui/models/dynamic-ui.models';
import {
  LAYOUT_POR_DEFECTO,
  TEMA_HVC,
  aplanarArbol,
  construirGrafo,
  construirLeyenda,
} from '../../utils/organigrama.utils';
import {
  descendientesDePuesto,
  etiquetaPuesto,
  mapearErrorEstructura,
} from '../../utils/estructura-organizacional.utils';

type Vista = 'organigrama' | 'catalogo';

const RECURSO = 'estructura-organizacional';

@Component({
  selector: 'app-estructura-organizacional-page',
  standalone: true,
  imports: [
    RouterLink,
    CustomIconComponent,
    PaginationComponent,
    UpsertPuestoOrganizacionalComponent,
    OrganigramaCanvasComponent,
    ModalAutorizacionComponent,
  ],
  templateUrl: './estructura-organizacional-page.html',
  styleUrl: './estructura-organizacional-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EstructuraOrganizacionalPageComponent implements OnInit {
  cuerpo = input<UiCuerpo | null>(null);
  readonly embebido = computed(() => this.cuerpo() !== null);

  private readonly estructuraService = inject(EstructuraOrganizacionalService);
  private readonly catalogoService = inject(CatalogoService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toastr = inject(ToastrService);
  readonly autorizacionService = inject(AutorizacionService);

  // ── Estado de la vista dual ──────────────────────────────────────────────
  vista = signal<Vista>('organigrama');
  esAdmin = computed(() => this.authService.user()?.rol?.esAdmin ?? false);

  // ── Catálogos maestros ───────────────────────────────────────────────────
  areas = signal<CatalogoOpcionDto[]>([]);
  niveles = signal<CatalogoOpcionDto[]>([]);
  tiposLinea = signal<CatalogoOpcionDto[]>([]);

  // ── Filtros compartidos ──────────────────────────────────────────────────
  busqueda = signal('');
  filtroAreaId = signal('');
  filtroNivelId = signal('');
  filtroLineaId = signal('');
  filtroActivo = signal('');
  incluirInactivos = signal(false);
  busquedaOrganigrama = signal('');

  // ── Catálogo / tabla ─────────────────────────────────────────────────────
  puestos = signal<PuestoOrganizacionalDto[]>([]);
  cargandoTabla = signal(true);
  pagination = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });

  // ── Organigrama ──────────────────────────────────────────────────────────
  arbol = signal<OrganigramaNodoDto[]>([]);
  totalArbol = signal(0);
  cargandoOrganigrama = signal(true);
  seleccionId = signal<string | null>(null);
  enfocarId = signal<string | null>(null);

  readonly grafo = computed(() =>
    construirGrafo(this.arbol(), LAYOUT_POR_DEFECTO, TEMA_HVC)
  );

  readonly leyenda = computed(() =>
    construirLeyenda(this.niveles(), this.tiposLinea(), TEMA_HVC)
  );

  readonly avisoOrganigrama = computed(() => {
    if (!this.busquedaOrganigrama().trim()) return '';
    return `Mostrando coincidencias y sus dependencias (${this.totalArbol()})`;
  });

  // ── Modal crear / editar ─────────────────────────────────────────────────
  puestoEdit = signal<PuestoOrganizacionalDto | null>(null);
  nuevoPuesto = signal(true);
  guardando = signal(false);
  formKey = signal(0);
  errorCampo = signal<{ campo: CampoFormularioPuesto | null; mensaje: string } | null>(null);
  puestosReferencia = signal<PuestoOrganizacionalDto[]>([]);

  readonly referenciasFormulario = computed<PuestoOrganizacionalDto[]>(() => {
    const editado = this.puestoEdit();
    const activos = this.puestosReferencia();
    if (!editado?.id) return activos;

    const prohibidos = descendientesDePuesto(editado.id, activos);
    prohibidos.add(editado.id);
    return activos.filter((puesto) => !prohibidos.has(puesto.id));
  });

  readonly suplentesDisponibles = computed<PuestoOrganizacionalDto[]>(() =>
    this.puestosReferencia()
  );

  // ── Modal detalle (catálogo) ─────────────────────────────────────────────
  puestoDetalle = signal<PuestoOrganizacionalDto | null>(null);

  // ── Modal opciones (catálogo) ────────────────────────────────────────────
  puestoOpciones = signal<PuestoOrganizacionalDto | null>(null);
  opcionesSuplenteId = signal<string | null>(null);
  opcionesActivo = signal(true);
  guardandoOpciones = signal(false);

  readonly suplentesOpciones = computed<PuestoOrganizacionalDto[]>(() => {
    const actual = this.puestoOpciones();
    return this.puestosReferencia().filter((puesto) => puesto.id !== actual?.id);
  });

  // ── Modal eliminar (catálogo) ────────────────────────────────────────────
  puestoEliminar = signal<PuestoOrganizacionalDto | null>(null);
  eliminando = signal(false);

  readonly descendientesEliminar = computed<PuestoOrganizacionalDto[]>(() => {
    const puesto = this.puestoEliminar();
    if (!puesto) return [];
    const ids = descendientesDePuesto(puesto.id, this.puestosReferencia());
    return this.puestosReferencia().filter((item) => ids.has(item.id));
  });

  // ── Modales (Preline) ────────────────────────────────────────────────────
  private readonly upsertModal = viewChild<ElementRef<HTMLDivElement>>('upsertModal');
  private readonly detalleModal = viewChild<ElementRef<HTMLDivElement>>('detalleModal');
  private readonly opcionesModal = viewChild<ElementRef<HTMLDivElement>>('opcionesModal');
  private readonly eliminarModal = viewChild<ElementRef<HTMLDivElement>>('eliminarModal');

  // ── Búsqueda con debounce y cancelación ──────────────────────────────────
  private readonly busquedaTabla$ = new Subject<string>();
  private readonly busquedaOrganigrama$ = new Subject<string>();
  private tablaRequestId = 0;
  private organigramaRequestId = 0;

  constructor() {
    this.busquedaTabla$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.cargarTabla());

    this.busquedaOrganigrama$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.cargarOrganigrama());
  }

  async ngOnInit(): Promise<void> {
    await this.cargarCatalogos();
    await Promise.all([this.cargarTabla(), this.cargarOrganigrama()]);
  }

  // ── Carga de datos ───────────────────────────────────────────────────────

  private async cargarCatalogos(): Promise<void> {
    const [areas, niveles, tiposLinea] = await Promise.all([
      this.catalogoService.getOpcionesPorCodigo('AREA_UNIDAD', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('NIVEL_JERARQUICO', { todos: true }),
      this.catalogoService.getOpcionesPorCodigo('TIPO_LINEA', { todos: true }),
    ]);

    if (areas?.success) this.areas.set(areas.data.opciones ?? []);
    if (niveles?.success) this.niveles.set(niveles.data.opciones ?? []);
    if (tiposLinea?.success) this.tiposLinea.set(tiposLinea.data.opciones ?? []);
  }

  async cargarTabla(): Promise<void> {
    const requestId = ++this.tablaRequestId;
    this.cargandoTabla.set(true);

    const estado = this.filtroActivo();
    const resp = await this.estructuraService.listar({
      page: this.pagination().page,
      limit: this.pagination().pageSize,
      busqueda: this.busqueda().trim(),
      areaId: this.filtroAreaId(),
      nivelJerarquicoId: this.filtroNivelId(),
      tipoLineaId: this.filtroLineaId(),
      activo: estado === '' ? undefined : estado === 'true',
    });

    if (requestId !== this.tablaRequestId) return;

    if (resp?.success) {
      this.puestos.set(resp.data ?? []);
      this.pagination.update((p) => ({ ...p, totalItems: resp.metadata?.total ?? 0 }));
    }
    this.cargandoTabla.set(false);
  }

  async cargarOrganigrama(): Promise<void> {
    const requestId = ++this.organigramaRequestId;
    this.cargandoOrganigrama.set(true);

    const resp = await this.estructuraService.organigrama({
      incluirInactivos: this.incluirInactivos(),
      busqueda: this.busquedaOrganigrama().trim(),
    });

    if (requestId !== this.organigramaRequestId) return;

    if (resp?.success) {
      const arbol = resp.data?.arbol ?? [];
      this.arbol.set(arbol);
      this.totalArbol.set(resp.data?.total ?? 0);

      const seleccion = this.seleccionId();
      if (seleccion && !aplanarArbol(arbol).some((nodo) => nodo.id === seleccion)) {
        this.seleccionId.set(null);
        this.toastr.info(
          'El puesto seleccionado ya no está visible en el organigrama.',
          'Selección liberada'
        );
      }
    }
    this.cargandoOrganigrama.set(false);
  }

  private async cargarPuestosReferencia(): Promise<void> {
    const resp = await this.estructuraService.listar({ todos: true });
    if (resp?.success) this.puestosReferencia.set(resp.data ?? []);
  }

  /** Tras cualquier mutación se reconsultan tabla y organigrama completos. */
  private async recargarTodo(): Promise<void> {
    await Promise.all([this.cargarTabla(), this.cargarOrganigrama()]);
  }

  // ── Filtros y búsqueda ───────────────────────────────────────────────────

  onBuscarTabla(valor: string): void {
    this.busqueda.set(valor);
    this.pagination.update((p) => ({ ...p, page: 1 }));
    this.busquedaTabla$.next(valor.trim());
  }

  onFiltroArea(areaId: string): void {
    this.filtroAreaId.set(areaId);
    this.reiniciarPaginaYCargar();
  }

  onFiltroNivel(nivelId: string): void {
    this.filtroNivelId.set(nivelId);
    this.reiniciarPaginaYCargar();
  }

  onFiltroLinea(lineaId: string): void {
    this.filtroLineaId.set(lineaId);
    this.reiniciarPaginaYCargar();
  }

  onFiltroEstado(estado: string): void {
    this.filtroActivo.set(estado);
    this.reiniciarPaginaYCargar();
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtroAreaId.set('');
    this.filtroNivelId.set('');
    this.filtroLineaId.set('');
    this.filtroActivo.set('');
    this.pagination.update((p) => ({ ...p, page: 1 }));
    void this.cargarTabla();
  }

  onChangePage(pagination: IPagination): void {
    this.pagination.set(pagination);
    void this.cargarTabla();
  }

  onBuscarOrganigrama(valor: string): void {
    this.busquedaOrganigrama.set(valor);
    this.busquedaOrganigrama$.next(valor.trim());
  }

  limpiarBusquedaOrganigrama(): void {
    this.busquedaOrganigrama.set('');
    this.busquedaOrganigrama$.next('');
  }

  cambiarIncluirInactivos(valor: boolean): void {
    this.incluirInactivos.set(valor);
    void this.cargarOrganigrama();
  }

  cambiarVista(vista: Vista): void {
    this.vista.set(vista);
  }

  private reiniciarPaginaYCargar(): void {
    this.pagination.update((p) => ({ ...p, page: 1 }));
    void this.cargarTabla();
  }

  // ── Selección sincronizada ───────────────────────────────────────────────

  seleccionarNodo(id: string): void {
    this.seleccionId.set(id);
  }

  verEnOrganigrama(id: string): void {
    this.seleccionId.set(null);
    this.vista.set('organigrama');
    queueMicrotask(() => {
      this.seleccionId.set(id);
      this.enfocarId.set(id);
    });
  }

  private enfocarPuesto(id: string): void {
    this.seleccionId.set(id);
    this.enfocarId.set(id);
  }

  // ── Modal crear / editar ─────────────────────────────────────────────────

  async abrirCrear(superiorId: string | null = null): Promise<void> {
    await this.cargarPuestosReferencia();

    this.nuevoPuesto.set(true);
    this.errorCampo.set(null);
    this.puestoEdit.set(this.puestoVacio(superiorId));
    this.formKey.update((k) => k + 1);
    this.abrirOverlay(this.upsertModal());
  }

  async abrirEditar(puesto: PuestoOrganizacionalDto): Promise<void> {
    await this.cargarPuestosReferencia();

    this.nuevoPuesto.set(false);
    this.errorCampo.set(null);
    this.puestoEdit.set(puesto);
    this.formKey.update((k) => k + 1);
    this.abrirOverlay(this.upsertModal());
  }

  cerrarModalUpsert(): void {
    this.cerrarOverlay(this.upsertModal());
    this.guardando.set(false);
    this.errorCampo.set(null);
  }

  async guardarPuesto(dto: CrearPuestoOrganizacionalRequest): Promise<void> {
    const esNuevo = this.nuevoPuesto();
    const id = this.puestoEdit()?.id;
    if (!esNuevo && !id) return;

    this.guardando.set(true);
    this.errorCampo.set(null);

    try {
      const resp = esNuevo
        ? await this.estructuraService.crear(dto)
        : await this.estructuraService.actualizar(id as string, dto);

      if (resp?.success) {
        const creadoId = esNuevo ? resp.data?.id : null;
        this.cerrarOverlay(this.upsertModal());
        this.toastr.success(resp.message, 'Éxito');
        await this.recargarTodo();
        if (creadoId) this.enfocarPuesto(creadoId);
      }
    } catch (error) {
      this.resolverErrorMutacion(error, {
        metodoHttp: esNuevo ? 'POST' : 'PATCH',
        body: dto,
        params: esNuevo ? undefined : { id: id as string },
        cerrarModal: () => this.cerrarOverlay(this.upsertModal()),
        onCampo: (mapeado) =>
          this.errorCampo.set({ campo: mapeado.campo, mensaje: mapeado.mensaje }),
        onExito: async () => {
          await this.recargarTodo();
        },
      });
    } finally {
      this.guardando.set(false);
    }
  }

  // ── Modal detalle (catálogo) ─────────────────────────────────────────────

  abrirDetalle(puesto: PuestoOrganizacionalDto): void {
    this.puestoDetalle.set(puesto);
    this.abrirOverlay(this.detalleModal());
  }

  cerrarDetalle(): void {
    this.cerrarOverlay(this.detalleModal());
    this.puestoDetalle.set(null);
  }

  verDesdeDetalle(id: string): void {
    this.cerrarDetalle();
    this.verEnOrganigrama(id);
  }

  // ── Modal opciones (catálogo) ────────────────────────────────────────────

  async abrirOpciones(puesto: PuestoOrganizacionalDto): Promise<void> {
    await this.cargarPuestosReferencia();
    this.puestoOpciones.set(puesto);
    this.opcionesSuplenteId.set(puesto.puestoSuplenteId ?? null);
    this.opcionesActivo.set(puesto.activo);
    this.abrirOverlay(this.opcionesModal());
  }

  cerrarOpciones(): void {
    this.cerrarOverlay(this.opcionesModal());
    this.puestoOpciones.set(null);
    this.guardandoOpciones.set(false);
  }

  async guardarOpciones(): Promise<void> {
    const puesto = this.puestoOpciones();
    if (!puesto) return;

    const dto: ActualizarOpcionesPuestoRequest = {};
    const suplente = this.opcionesSuplenteId();
    if (suplente !== (puesto.puestoSuplenteId ?? null)) dto.puestoSuplenteId = suplente;
    if (this.opcionesActivo() !== puesto.activo) dto.activo = this.opcionesActivo();

    if (!Object.keys(dto).length) {
      this.cerrarOpciones();
      return;
    }

    this.guardandoOpciones.set(true);
    try {
      const resp = await this.estructuraService.actualizarOpciones(puesto.id, dto);
      if (resp?.success) {
        this.cerrarOpciones();
        this.toastr.success(resp.message, 'Éxito');
        await this.recargarTodo();
      }
    } catch (error) {
      this.resolverErrorMutacion(error, {
        metodoHttp: 'PATCH',
        body: dto,
        params: { id: puesto.id },
        cerrarModal: () => this.cerrarOpciones(),
        onExito: async () => {
          await this.recargarTodo();
        },
      });
    } finally {
      this.guardandoOpciones.set(false);
    }
  }

  // ── Modal eliminar (catálogo) ────────────────────────────────────────────

  async abrirEliminar(puesto: PuestoOrganizacionalDto): Promise<void> {
    await this.cargarPuestosReferencia();
    this.puestoEliminar.set(puesto);
    this.abrirOverlay(this.eliminarModal());
  }

  cerrarEliminar(): void {
    this.cerrarOverlay(this.eliminarModal());
    this.puestoEliminar.set(null);
    this.eliminando.set(false);
  }

  async confirmarEliminar(): Promise<void> {
    const puesto = this.puestoEliminar();
    if (!puesto) return;

    this.eliminando.set(true);
    try {
      const resp = await this.estructuraService.eliminar(puesto.id);
      if (resp?.success) {
        this.cerrarEliminar();
        this.toastr.success(resp.message, 'Éxito');
        await this.recargarTodo();
      }
    } catch (error) {
      this.resolverErrorMutacion(error, {
        metodoHttp: 'DELETE',
        params: { id: puesto.id },
        cerrarModal: () => this.cerrarEliminar(),
        onExito: async () => {
          await this.recargarTodo();
        },
      });
    } finally {
      this.eliminando.set(false);
    }
  }

  /** Soft-toggle de la columna Estado. */
  async cambiarEstado(puesto: PuestoOrganizacionalDto, activo: boolean): Promise<void> {
    if (puesto.activo === activo) return;

    this.puestos.update((lista) =>
      lista.map((item) => (item.id === puesto.id ? { ...item, activo } : item))
    );

    try {
      const resp = await this.estructuraService.actualizarOpciones(puesto.id, { activo });
      if (resp?.success) {
        this.toastr.success(resp.message, 'Éxito');
        await this.recargarTodo();
      }
    } catch (error) {
      this.revertirEstado(puesto);
      this.resolverErrorMutacion(error, {
        metodoHttp: 'PATCH',
        body: { activo },
        params: { id: puesto.id },
        onExito: async () => {
          await this.recargarTodo();
        },
      });
    }
  }

  // ── Flujo de autorización (428) y errores de dominio ─────────────────────

  private resolverErrorMutacion(
    error: unknown,
    contexto: {
      metodoHttp: string;
      body?: unknown;
      params?: Record<string, string>;
      cerrarModal?: () => void;
      onCampo?: (mapeado: ReturnType<typeof mapearErrorEstructura>) => void;
      onExito?: () => void | Promise<void>;
    }
  ): void {
    const mapeado = mapearErrorEstructura(error);

    if (mapeado.esAutorizacion) {
      contexto.cerrarModal?.();
      this.autorizacionService.handleError428(error, {
        endpoint: RECURSO,
        metodoHttp: contexto.metodoHttp,
        body: contexto.body as Record<string, unknown> | undefined,
        params: contexto.params,
        onSuccess: () => {
          void (async () => {
            if (contexto.onExito) await contexto.onExito();
            else await this.recargarTodo();
          })();
        },
      });
      return;
    }

    this.toastr.error(mapeado.mensaje, 'Error');
    contexto.onCampo?.(mapeado);
  }

  private revertirEstado(puesto: PuestoOrganizacionalDto): void {
    this.puestos.update((lista) =>
      lista.map((item) => (item.id === puesto.id ? { ...item, activo: puesto.activo } : item))
    );
  }

  private puestoVacio(superiorId: string | null): PuestoOrganizacionalDto {
    return {
      id: '',
      codigo: '',
      nombre: '',
      areaId: '',
      nivelJerarquicoId: '',
      tipoLineaId: '',
      puestoSuperiorId: superiorId,
      puestoSuplenteId: null,
      activo: true,
      created_at: '',
      updated_at: null,
      deleted_at: null,
    };
  }

  // ── Utilidades de plantilla ──────────────────────────────────────────────

  nombreArea(puesto: PuestoOrganizacionalDto): string {
    return puesto.area?.nombre ?? '—';
  }

  nombreLinea(puesto: PuestoOrganizacionalDto): string {
    return puesto.tipoLinea?.nombre ?? '—';
  }

  esLineaPunteada(puesto: PuestoOrganizacionalDto): boolean {
    return puesto.tipoLinea?.codigo === TIPO_LINEA_PUNTEADA;
  }

  nombreSuperior(puesto: PuestoOrganizacionalDto): string {
    if (puesto.puestoSuperior) return etiquetaPuesto(puesto.puestoSuperior);
    return puesto.puestoSuperiorId ? '—' : 'Raíz (sin superior)';
  }

  nombreSuplente(puesto: PuestoOrganizacionalDto): string {
    return puesto.puestoSuplente ? etiquetaPuesto(puesto.puestoSuplente) : '—';
  }

  fecha(valor: string | null | undefined): string {
    if (!valor) return '—';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '—';
    return fecha.toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  private abrirOverlay(modal?: ElementRef<HTMLDivElement>): void {
    const modalEl = modal?.nativeElement;
    if (!modalEl) return;
    if ((window as any).HSOverlay) {
      new (window as any).HSOverlay(modalEl).open();
    } else {
      modalEl.classList.remove('hidden');
      modalEl.classList.add('pointer-events-auto');
    }
  }

  private cerrarOverlay(modal?: ElementRef<HTMLDivElement>): void {
    const modalEl = modal?.nativeElement;
    if (!modalEl) return;
    if ((window as any).HSOverlay) {
      (window as any).HSOverlay.close(modalEl);
    } else {
      modalEl.classList.add('hidden');
      modalEl.classList.remove('open', 'pointer-events-auto');
    }
  }
}
