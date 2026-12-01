import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { InfoTooltipComponent } from '../../../shared/components/info-tooltip/info-tooltip';
import { UpsertCatalogoComponent } from '../../components/upsert-catalogo/upsert-catalogo';
import { UpsertCatalogoOpcionComponent } from '../../components/upsert-catalogo-opcion/upsert-catalogo-opcion';
import {
  CatalogoDto,
  CatalogoOpcionDto,
  CreateCatalogoOpcionRequest,
  CreateCatalogoRequest,
} from '../../../../interfaces/catalogos';
import {
  IConfigFuncionalidad,
  IConfigModulo,
} from '../../../../interfaces/config';
import { IPagination } from '../../../../interfaces/shared';
import { CatalogoService } from '../../../../services/auth/catalogo.service';
import { ConfigModuloService } from '../../../../services/auth/config-modulo.service';
import { ConfigFuncionalidadService } from '../../../../services/auth/config-funcionalidad.service';
import { descargarPlantillaCatalogos } from '../../utils/catalogo.utils';

type ObjetivoEliminacion = {
  tipo: 'catalogo' | 'opcion';
  id: string;
  nombre: string;
  codigo: string;
};

@Component({
  selector: 'app-catalogos-page',
  standalone: true,
  imports: [
    RouterLink,
    CustomIconComponent,
    PaginationComponent,
    InfoTooltipComponent,
    UpsertCatalogoComponent,
    UpsertCatalogoOpcionComponent,
  ],
  templateUrl: './catalogos-page.html',
  styleUrl: './catalogos-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CatalogosPageComponent implements OnInit {
  private readonly catalogoService = inject(CatalogoService);
  private readonly moduloService = inject(ConfigModuloService);
  private readonly funcionalidadService = inject(ConfigFuncionalidadService);

  catalogos = signal<CatalogoDto[]>([]);
  modulos = signal<IConfigModulo[]>([]);
  funcionalidades = signal<IConfigFuncionalidad[]>([]);

  isLoading = signal(true);
  busqueda = signal('');
  filtroModuloId = signal('');
  filtroFuncionalidadId = signal('');
  pagination = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });

  // ── Modal de catálogo ────────────────────────────────────────────────────
  catalogoEdit = signal<CatalogoDto | null>(null);
  nuevoCatalogo = signal(true);
  guardandoCatalogo = signal(false);
  opcionesRegistradas = signal(0);
  formKeyCatalogo = signal(0);

  // ── Modal de opciones ────────────────────────────────────────────────────
  catalogoOpciones = signal<CatalogoDto | null>(null);
  opciones = signal<CatalogoOpcionDto[]>([]);
  opcionesPadre = signal<CatalogoOpcionDto[]>([]);
  busquedaOpciones = signal('');
  isLoadingOpciones = signal(false);

  // ── Modal de opción ──────────────────────────────────────────────────────
  opcionEdit = signal<CatalogoOpcionDto | null>(null);
  nuevaOpcion = signal(true);
  guardandoOpcion = signal(false);
  formKeyOpcion = signal(0);

  // ── Eliminación ──────────────────────────────────────────────────────────
  objetivoEliminacion = signal<ObjetivoEliminacion | null>(null);
  eliminando = signal(false);

  readonly tituloModalCatalogo = computed(() =>
    this.nuevoCatalogo() ? 'Nuevo catálogo' : 'Editar catálogo'
  );

  readonly tituloModalOpcion = computed(() =>
    this.nuevaOpcion() ? 'Nueva opción' : 'Editar opción'
  );

  @ViewChild('upsertCatalogoModal', { static: true })
  upsertCatalogoModal!: ElementRef<HTMLDivElement>;

  @ViewChild('deleteModal', { static: true })
  deleteModal!: ElementRef<HTMLDivElement>;

  @ViewChild('opcionesModal', { static: true })
  opcionesModal!: ElementRef<HTMLDivElement>;

  @ViewChild('opcionFormModal', { static: true })
  opcionFormModal!: ElementRef<HTMLDivElement>;

  funcionalidadesFiltro = computed<IConfigFuncionalidad[]>(() => {
    const moduloId = this.filtroModuloId();
    const lista = moduloId
      ? this.funcionalidades().filter((f) => f.moduloId === moduloId)
      : this.funcionalidades();
    return [...lista].sort(
      (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)
    );
  });

  catalogosFiltrados = computed<CatalogoDto[]>(() => {
    const term = this.normalize(this.busqueda());
    const moduloId = this.filtroModuloId();
    const funcionalidadId = this.filtroFuncionalidadId();

    return [...this.catalogos()]
      .filter((c) => {
        if (moduloId && this.moduloDeCatalogo(c) !== moduloId) return false;
        if (funcionalidadId && c.funcionalidadId !== funcionalidadId) return false;
        if (!term) return true;

        return (
          this.normalize(c.codigo).includes(term) ||
          this.normalize(c.nombre).includes(term) ||
          this.normalize(c.descripcion ?? '').includes(term) ||
          this.normalize(this.nombreModulo(this.moduloDeCatalogo(c))).includes(term) ||
          this.normalize(this.nombreFuncionalidad(c.funcionalidadId)).includes(term) ||
          this.normalize(this.nombrePadre(c)).includes(term)
        );
      })
      .sort(
        (a, b) => a.nombre.localeCompare(b.nombre) || a.codigo.localeCompare(b.codigo)
      );
  });

  /** Catálogos disponibles como padre, excluyendo el propio y sus descendientes. */
  catalogosPadre = computed<CatalogoDto[]>(() => {
    const edit = this.catalogoEdit();
    if (!edit) {
      return this.catalogos().filter((c) => c.activo);
    }

    const prohibidos = this.descendientes(edit.id);
    prohibidos.add(edit.id);

    return this.catalogos().filter((c) => c.activo && !prohibidos.has(c.id));
  });

  nombreCatalogoPadre = computed(() => {
    const padreId = this.catalogoOpciones()?.catalogoPadreId;
    if (!padreId) return '';
    return this.nombrePadre(this.catalogoOpciones()!);
  });

  opcionesFiltradas = computed<CatalogoOpcionDto[]>(() => {
    const term = this.normalize(this.busquedaOpciones());
    const lista = [...this.opciones()].sort(
      (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)
    );
    if (!term) return lista;

    return lista.filter(
      (o) =>
        this.normalize(o.codigo).includes(term) ||
        this.normalize(o.nombre).includes(term) ||
        this.normalize(this.nombreOpcionPadre(o)).includes(term)
    );
  });

  async ngOnInit(): Promise<void> {
    await this.cargarTodo();
  }

  private async cargarTodo(): Promise<void> {
    this.isLoading.set(true);
    try {
      const [cats, mods, funcs] = await Promise.all([
        this.catalogoService.getCatalogos({ todos: true }),
        this.moduloService.getModulos({ todos: true }),
        this.funcionalidadService.getFuncionalidades({ todos: true }),
      ]);

      if (cats?.success) this.catalogos.set(cats.data ?? []);
      if (mods?.success) this.modulos.set(mods.data ?? []);
      if (funcs?.success) this.funcionalidades.set(funcs.data ?? []);
    } finally {
      this.isLoading.set(false);
      this.updatePaginationTotals();
    }
  }

  // ── Filtros y paginación ─────────────────────────────────────────────────

  onSearch(term: string): void {
    this.busqueda.set(term);
    this.pagination.update((p) => ({ ...p, page: 1 }));
    this.updatePaginationTotals();
  }

  onFiltroModulo(moduloId: string): void {
    this.filtroModuloId.set(moduloId);
    const actual = this.filtroFuncionalidadId();
    if (actual && !this.funcionalidadesFiltro().some((f) => f.id === actual)) {
      this.filtroFuncionalidadId.set('');
    }
    this.pagination.update((p) => ({ ...p, page: 1 }));
    this.updatePaginationTotals();
  }

  onFiltroFuncionalidad(funcionalidadId: string): void {
    this.filtroFuncionalidadId.set(funcionalidadId);
    this.pagination.update((p) => ({ ...p, page: 1 }));
    this.updatePaginationTotals();
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtroModuloId.set('');
    this.filtroFuncionalidadId.set('');
    this.pagination.update((p) => ({ ...p, page: 1 }));
    this.updatePaginationTotals();
  }

  onChangePage(p: IPagination): void {
    this.pagination.set(p);
  }

  getPageSlice(): CatalogoDto[] {
    const { page, pageSize } = this.pagination();
    const start = (page - 1) * pageSize;
    return this.catalogosFiltrados().slice(start, start + pageSize);
  }

  private updatePaginationTotals(): void {
    const total = this.catalogosFiltrados().length;
    this.pagination.update((p) => ({ ...p, totalItems: total }));
  }

  descargarPlantilla(): void {
    descargarPlantillaCatalogos();
  }

  // ── Resolución de nombres ────────────────────────────────────────────────

  moduloDeCatalogo(catalogo: CatalogoDto | null): string {
    if (!catalogo) return '';
    return (
      catalogo.funcionalidad?.moduloId ||
      this.funcionalidades().find((f) => f.id === catalogo.funcionalidadId)?.moduloId ||
      ''
    );
  }

  nombreModulo(moduloId: string): string {
    if (!moduloId) return '—';
    return this.modulos().find((m) => m.id === moduloId)?.nombre || '—';
  }

  nombreFuncionalidad(funcionalidadId: string): string {
    if (!funcionalidadId) return '—';
    return this.funcionalidades().find((f) => f.id === funcionalidadId)?.nombre || '—';
  }

  /** Descripción del módulo filtrado; '' cuando no hay selección. */
  descripcionModulo(moduloId: string): string {
    if (!moduloId) return '';
    return (this.modulos().find((m) => m.id === moduloId)?.descripcion || '').trim();
  }

  /** Descripción de la funcionalidad filtrada; '' cuando no hay selección. */
  descripcionFuncionalidad(funcionalidadId: string): string {
    if (!funcionalidadId) return '';
    return (this.funcionalidades().find((f) => f.id === funcionalidadId)?.descripcion || '').trim();
  }

  nombrePadre(catalogo: CatalogoDto): string {
    const padreId = catalogo.catalogoPadreId;
    if (!padreId) return '—';
    const padre =
      catalogo.catalogoPadre ?? this.catalogos().find((c) => c.id === padreId);
    return padre ? `${padre.nombre} (${padre.codigo})` : '—';
  }

  nombreOpcionPadre(opcion: CatalogoOpcionDto): string {
    if (!opcion.opcionPadreId) return '—';
    const padre =
      opcion.opcionPadre ??
      this.opciones().find((o) => o.id === opcion.opcionPadreId) ??
      this.opcionesPadre().find((o) => o.id === opcion.opcionPadreId);
    return padre ? `${padre.codigo} - ${padre.nombre}` : '—';
  }

  // ── Modal de catálogo ────────────────────────────────────────────────────

  abrirModalCrearCatalogo(): void {
    this.nuevoCatalogo.set(true);
    this.catalogoEdit.set(null);
    this.opcionesRegistradas.set(0);
    this.formKeyCatalogo.update((k) => k + 1);
    this.abrirOverlay(this.upsertCatalogoModal?.nativeElement);
  }

  async abrirModalEditarCatalogo(catalogo: CatalogoDto): Promise<void> {
    this.nuevoCatalogo.set(false);
    this.catalogoEdit.set({ ...catalogo });
    this.opcionesRegistradas.set(0);
    this.formKeyCatalogo.update((k) => k + 1);
    this.abrirOverlay(this.upsertCatalogoModal?.nativeElement);

    const resp = await this.catalogoService.getOpciones(catalogo.id, {
      page: 1,
      limit: 1,
    });
    if (resp?.success) {
      this.opcionesRegistradas.set(Number(resp.metadata?.total ?? 0));
    }
  }

  cerrarModalCatalogo(): void {
    this.cerrarOverlay(this.upsertCatalogoModal?.nativeElement);
  }

  async guardarCatalogo(payload: CreateCatalogoRequest): Promise<void> {
    const esNuevo = this.nuevoCatalogo();
    const id = this.catalogoEdit()?.id;
    if (!esNuevo && !id) return;

    this.guardandoCatalogo.set(true);
    try {
      const resp = esNuevo
        ? await this.catalogoService.createCatalogo(payload)
        : await this.catalogoService.updateCatalogo(id!, payload);

      if (resp?.success) {
        this.cerrarModalCatalogo();
        await this.cargarTodo();
      }
    } finally {
      this.guardandoCatalogo.set(false);
    }
  }

  async cambiarActivoCatalogo(catalogo: CatalogoDto, activo: boolean): Promise<void> {
    if (catalogo.activo === activo) return;

    this.catalogos.update((lista) =>
      lista.map((c) => (c.id === catalogo.id ? { ...c, activo } : c))
    );

    const resp = await this.catalogoService.updateCatalogo(catalogo.id, { activo });
    if (!resp?.success) {
      this.catalogos.update((lista) =>
        lista.map((c) =>
          c.id === catalogo.id ? { ...c, activo: catalogo.activo } : c
        )
      );
    }
  }

  // ── Modal de opciones ────────────────────────────────────────────────────

  async abrirOpciones(catalogo: CatalogoDto): Promise<void> {
    this.catalogoOpciones.set({ ...catalogo });
    this.busquedaOpciones.set('');
    this.abrirOverlay(this.opcionesModal?.nativeElement);
    await this.cargarOpciones();
  }

  private async cargarOpciones(): Promise<void> {
    const catalogo = this.catalogoOpciones();
    if (!catalogo) return;

    this.isLoadingOpciones.set(true);
    try {
      const resp = await this.catalogoService.getOpciones(catalogo.id, {
        todos: true,
      });
      if (resp?.success) this.opciones.set(resp.data ?? []);
      await this.cargarOpcionesPadre();
    } finally {
      this.isLoadingOpciones.set(false);
    }
  }

  private async cargarOpcionesPadre(): Promise<void> {
    const padreId = this.catalogoOpciones()?.catalogoPadreId;
    if (!padreId) {
      this.opcionesPadre.set([]);
      return;
    }

    const resp = await this.catalogoService.getOpciones(padreId, {
      todos: true,
      activo: true,
    });
    this.opcionesPadre.set(resp?.success ? resp.data ?? [] : []);
  }

  cerrarModalOpciones(): void {
    this.cerrarOverlay(this.opcionFormModal?.nativeElement);
    this.cerrarOverlay(this.opcionesModal?.nativeElement);
    this.catalogoOpciones.set(null);
    this.opciones.set([]);
    this.opcionesPadre.set([]);
  }

  onBuscarOpciones(term: string): void {
    this.busquedaOpciones.set(term);
  }

  // ── Modal de opción ──────────────────────────────────────────────────────

  abrirModalCrearOpcion(): void {
    if (!this.catalogoOpciones()) return;
    this.nuevaOpcion.set(true);
    this.opcionEdit.set(null);
    this.formKeyOpcion.update((k) => k + 1);
    this.abrirOverlay(this.opcionFormModal?.nativeElement);
  }

  abrirModalEditarOpcion(opcion: CatalogoOpcionDto): void {
    this.nuevaOpcion.set(false);
    this.opcionEdit.set({ ...opcion });

    // Si la opción conserva un padre inactivo, se inyecta para no perder el
    // vínculo al editar (el backend lo permite si la rama no cambia).
    const padre = opcion.opcionPadre;
    if (padre && !this.opcionesPadre().some((o) => o.id === padre.id)) {
      this.opcionesPadre.update((lista) => [...lista, padre]);
    }

    this.formKeyOpcion.update((k) => k + 1);
    this.abrirOverlay(this.opcionFormModal?.nativeElement);
  }

  cerrarModalOpcion(): void {
    this.cerrarOverlay(this.opcionFormModal?.nativeElement);
  }

  async cambiarActivoOpcion(opcion: CatalogoOpcionDto, activo: boolean): Promise<void> {
    const catalogo = this.catalogoOpciones();
    if (!catalogo || opcion.activo === activo) return;

    this.opciones.update((lista) =>
      lista.map((o) => (o.id === opcion.id ? { ...o, activo } : o))
    );

    const resp = await this.catalogoService.updateOpcion(catalogo.id, opcion.id, {
      activo,
    });
    if (!resp?.success) {
      this.opciones.update((lista) =>
        lista.map((o) => (o.id === opcion.id ? { ...o, activo: opcion.activo } : o))
      );
    }
  }

  async guardarOpcion(payload: CreateCatalogoOpcionRequest): Promise<void> {
    const catalogo = this.catalogoOpciones();
    if (!catalogo) return;

    const esNueva = this.nuevaOpcion();
    const id = this.opcionEdit()?.id;
    if (!esNueva && !id) return;

    this.guardandoOpcion.set(true);
    try {
      const resp = esNueva
        ? await this.catalogoService.createOpcion(catalogo.id, payload)
        : await this.catalogoService.updateOpcion(catalogo.id, id!, payload);

      if (resp?.success) {
        this.cerrarModalOpcion();
        await this.cargarOpciones();
      }
    } finally {
      this.guardandoOpcion.set(false);
    }
  }

  // ── Eliminación ──────────────────────────────────────────────────────────

  confirmarEliminarCatalogo(catalogo: CatalogoDto): void {
    this.objetivoEliminacion.set({
      tipo: 'catalogo',
      id: catalogo.id,
      nombre: catalogo.nombre,
      codigo: catalogo.codigo,
    });
    this.abrirOverlay(this.deleteModal?.nativeElement);
  }

  confirmarEliminarOpcion(opcion: CatalogoOpcionDto): void {
    this.objetivoEliminacion.set({
      tipo: 'opcion',
      id: opcion.id,
      nombre: opcion.nombre,
      codigo: opcion.codigo,
    });
    this.abrirOverlay(this.deleteModal?.nativeElement);
  }

  cerrarModalEliminar(): void {
    this.cerrarOverlay(this.deleteModal?.nativeElement);
    this.objetivoEliminacion.set(null);
  }

  async ejecutarEliminacion(): Promise<void> {
    const objetivo = this.objetivoEliminacion();
    const catalogo = this.catalogoOpciones();
    if (!objetivo) return;

    this.eliminando.set(true);
    try {
      if (objetivo.tipo === 'catalogo') {
        const resp = await this.catalogoService.deleteCatalogo(objetivo.id);
        if (resp?.success) {
          this.cerrarModalEliminar();
          await this.cargarTodo();
        }
        return;
      }

      if (!catalogo) return;
      const resp = await this.catalogoService.deleteOpcion(catalogo.id, objetivo.id);
      if (resp?.success) {
        this.cerrarModalEliminar();
        await this.cargarOpciones();
      }
    } finally {
      this.eliminando.set(false);
    }
  }

  // ── Utilidades ───────────────────────────────────────────────────────────

  private descendientes(catalogoId: string): Set<string> {
    const resultado = new Set<string>();
    const pendientes = [catalogoId];

    while (pendientes.length) {
      const actual = pendientes.pop()!;
      for (const hijo of this.catalogos()) {
        if (hijo.catalogoPadreId === actual && !resultado.has(hijo.id)) {
          resultado.add(hijo.id);
          pendientes.push(hijo.id);
        }
      }
    }

    return resultado;
  }

  private normalize(valor: string): string {
    return (valor || '').toLowerCase().trim();
  }

  private abrirOverlay(modalEl?: HTMLDivElement): void {
    if (!modalEl) return;
    if ((window as any).HSOverlay) {
      new (window as any).HSOverlay(modalEl).open();
    } else {
      modalEl.classList.remove('hidden');
      modalEl.classList.add('pointer-events-auto');
    }
  }

  private cerrarOverlay(modalEl?: HTMLDivElement): void {
    if (!modalEl) return;
    if ((window as any).HSOverlay) {
      (window as any).HSOverlay.close(modalEl);
    } else {
      modalEl.classList.add('hidden');
      modalEl.classList.remove('open', 'pointer-events-auto');
    }
  }
}
