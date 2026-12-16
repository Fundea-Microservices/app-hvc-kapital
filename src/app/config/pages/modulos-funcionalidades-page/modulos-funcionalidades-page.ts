import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { ModalAutorizacionComponent } from '../../../auth/components/modal-autorizacion/modal-autorizacion';
import { UpsertConfigModuloComponent } from '../../components/upsert-config-modulo/upsert-config-modulo';
import { UpsertConfigFuncionalidadComponent } from '../../components/upsert-config-funcionalidad/upsert-config-funcionalidad';
import {
  ConfigModuloPayload,
  ConfigFuncionalidadPayload,
  IConfigModulo,
  IConfigFuncionalidad,
} from '../../../../interfaces/config';
import { ConfigModuloService } from '../../../../services/auth/config-modulo.service';
import { ConfigFuncionalidadService } from '../../../../services/auth/config-funcionalidad.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { UiCuerpo } from '../../dynamic-ui/models/dynamic-ui.models';

@Component({
  selector: 'app-modulos-funcionalidades-page',
  standalone: true,
  imports: [
    RouterLink,
    CustomIconComponent,
    UpsertConfigModuloComponent,
    UpsertConfigFuncionalidadComponent,
    ModalAutorizacionComponent,
  ],
  templateUrl: './modulos-funcionalidades-page.html',
  styleUrl: './modulos-funcionalidades-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ModulosFuncionalidadesPageComponent implements OnInit {
  cuerpo = input<UiCuerpo | null>(null);
  readonly embebido = computed(() => this.cuerpo() !== null);

  private readonly moduloService = inject(ConfigModuloService);
  private readonly funcionalidadService = inject(ConfigFuncionalidadService);
  readonly autorizacionService = inject(AutorizacionService);

  modulos = signal<IConfigModulo[]>([]);
  funcionalidades = signal<IConfigFuncionalidad[]>([]);
  moduloSeleccionadoId = signal<string>('');

  busquedaModulos = signal('');
  busquedaFuncionalidades = signal('');

  isLoadingModulos = signal(true);
  isLoadingFuncionalidades = signal(true);

  // ── CRUD de módulos (Paso 2) ──────────────────────────────────────────
  moduloEdit = signal<IConfigModulo | null>(null);
  nuevoModulo = signal(true);
  guardandoModulo = signal(false);
  formKeyModulo = signal(0);

  tituloModalModulo = computed(() =>
    this.nuevoModulo() ? 'Nuevo módulo' : 'Editar módulo'
  );

  ordenSugerido = computed(() => {
    const ordenes = this.modulos().map((m) => m.orden);
    return (ordenes.length ? Math.max(...ordenes) : 0) + 1;
  });

  // ── CRUD de funcionalidades (Paso 3) ────────────────────────────────────────
  funcionalidadEdit = signal<IConfigFuncionalidad | null>(null);
  nuevaFuncionalidad = signal(true);
  guardandoFuncionalidad = signal(false);
  formKeyFuncionalidad = signal(0);

  tituloModalFuncionalidad = computed(() =>
    this.nuevaFuncionalidad() ? 'Nueva funcionalidad' : 'Editar funcionalidad'
  );

  // ── Reordenamiento (Paso 4) ───────────────────────────────────────────
  reordenandoModulo = signal(false);
  reordenandoFuncionalidad = signal(false);
  dragModuloId = signal<string | null>(null);
  dragFuncionalidadId = signal<string | null>(null);
  moduloDropId = signal<string | null>(null);
  funcionalidadDropId = signal<string | null>(null);

  /**
   * El reordenamiento solo se permite sobre la lista completa: con un filtro
   * activo el destino visible no coincide con el orden real del backend.
   */
  reorderModulosBloqueado = computed(() => this.busquedaModulos().trim().length > 0);
  reorderFuncionalidadesBloqueado = computed(() => this.busquedaFuncionalidades().trim().length > 0);

  @ViewChild('upsertModuloModal', { static: true })
  upsertModuloModal!: ElementRef<HTMLDivElement>;

  @ViewChild('deleteModuloModal', { static: true })
  deleteModuloModal!: ElementRef<HTMLDivElement>;

  @ViewChild('upsertFuncionalidadModal', { static: true })
  upsertFuncionalidadModal!: ElementRef<HTMLDivElement>;

  @ViewChild('deleteFuncionalidadModal', { static: true })
  deleteFuncionalidadModal!: ElementRef<HTMLDivElement>;

  moduloSeleccionado = computed<IConfigModulo | null>(() => {
    const id = this.moduloSeleccionadoId();
    return this.modulos().find((m) => m.id === id) ?? null;
  });

  modulosOrdenados = computed<IConfigModulo[]>(() =>
    [...this.modulos()].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
  );

  modulosFiltrados = computed<IConfigModulo[]>(() => {
    const term = this.normalize(this.busquedaModulos());
    return this.modulosOrdenados()
      .filter((m) => !term
        || this.normalize(m.codigo).includes(term)
        || this.normalize(m.nombre).includes(term)
        || this.normalize(m.descripcion ?? '').includes(term));
  });

  funcionalidadesDelModulo = computed<IConfigFuncionalidad[]>(() => {
    const moduloId = this.moduloSeleccionadoId();
    if (!moduloId) return [];
    return this.funcionalidades()
      .filter((p) => p.moduloId === moduloId)
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  });

  funcionalidadesFiltradas = computed<IConfigFuncionalidad[]>(() => {
    const term = this.normalize(this.busquedaFuncionalidades());
    const lista = this.funcionalidadesDelModulo();
    if (!term) return lista;
    return lista.filter((p) =>
      this.normalize(p.codigo).includes(term)
      || this.normalize(p.nombre).includes(term)
      || this.normalize(p.descripcion ?? '').includes(term)
    );
  });

  async ngOnInit(): Promise<void> {
    await this.cargarTodo();
  }

  async cargarTodo(): Promise<void> {
    await Promise.all([this.cargarModulos(), this.cargarFuncionalidades()]);
    this.asegurarSeleccionValida();
  }

  /** Carga independiente: un panel no queda bloqueado por el otro. */
  private async cargarModulos(): Promise<void> {
    this.isLoadingModulos.set(true);
    try {
      const resp = await this.moduloService.getModulos({ todos: true });
      if (resp?.success) this.modulos.set(resp.data ?? []);
    } finally {
      this.isLoadingModulos.set(false);
    }
  }

  private async cargarFuncionalidades(): Promise<void> {
    this.isLoadingFuncionalidades.set(true);
    try {
      const resp = await this.funcionalidadService.getFuncionalidades({ todos: true });
      if (resp?.success) this.funcionalidades.set(resp.data ?? []);
    } finally {
      this.isLoadingFuncionalidades.set(false);
    }
  }

  private asegurarSeleccionValida(): void {
    const actual = this.moduloSeleccionadoId();
    const lista = this.modulos();
    if (!actual || !lista.some((m) => m.id === actual)) {
      this.moduloSeleccionadoId.set(lista[0]?.id ?? '');
    }
  }

  seleccionarModulo(moduloId: string): void {
    if (moduloId === this.moduloSeleccionadoId()) return;
    this.moduloSeleccionadoId.set(moduloId);
    this.busquedaFuncionalidades.set('');
  }

  onBuscarModulos(term: string): void {
    this.busquedaModulos.set(term);
  }

  onBuscarFuncionalidades(term: string): void {
    this.busquedaFuncionalidades.set(term);
  }

  contarFuncionalidades(moduloId: string): number {
    return this.funcionalidades().filter((p) => p.moduloId === moduloId).length;
  }

  contarFuncionalidadesActivas(moduloId: string): number {
    return this.funcionalidades().filter((p) => p.moduloId === moduloId && p.activo).length;
  }

  // ── Modales ───────────────────────────────────────────────────────────

  abrirModalCrearModulo(): void {
    this.abrirModalModulo(true, null);
  }

  abrirModalEditarModulo(modulo: IConfigModulo): void {
    this.abrirModalModulo(false, modulo);
  }

  private abrirModalModulo(nuevo: boolean, modulo: IConfigModulo | null): void {
    this.nuevoModulo.set(nuevo);
    this.moduloEdit.set(modulo ? { ...modulo } : null);
    this.formKeyModulo.update((key) => key + 1);
    this.abrirOverlay(this.upsertModuloModal?.nativeElement);
  }

  abrirModalEliminarModulo(modulo: IConfigModulo): void {
    this.moduloEdit.set({ ...modulo });
    this.abrirOverlay(this.deleteModuloModal?.nativeElement);
  }

  cerrarModalesModulo(): void {
    this.cerrarOverlay(this.upsertModuloModal?.nativeElement);
    this.cerrarOverlay(this.deleteModuloModal?.nativeElement);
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

  // ── Escrituras ────────────────────────────────────────────────────────

  async guardarModulo(payload: ConfigModuloPayload): Promise<void> {
    const esNuevo = this.nuevoModulo();
    const id = this.moduloEdit()?.id;
    if (!esNuevo && !id) return;

    // En edición no se envía `orden`: solo cambia con drag & drop (Paso 4).
    const payloadSinOrden = { ...payload };
    delete payloadSinOrden.orden;
    const body = esNuevo ? payload : payloadSinOrden;

    this.guardandoModulo.set(true);
    try {
      const resp = esNuevo
        ? await this.moduloService.createModulo(payload)
        : await this.moduloService.updateModulo(id!, payloadSinOrden);

      if (resp?.success) {
        this.cerrarModalesModulo();
        await this.cargarTodo();
        const idGuardado = esNuevo ? resp.data?.id : id;
        if (idGuardado) this.moduloSeleccionadoId.set(idGuardado);
        this.busquedaFuncionalidades.set('');
      }
    } catch (error: any) {
      this.autorizacionService.handleError428(error, {
        endpoint: 'modulos',
        metodoHttp: esNuevo ? 'POST' : 'PATCH',
        body,
        params: !esNuevo && id ? { id } : undefined,
        closeModal: () => this.cerrarModalesModulo(),
        onSuccess: async (data) => {
          await this.cargarTodo();
          const creadoId = esNuevo ? (data as any)?.ejecucion?.id : id;
          if (creadoId) this.moduloSeleccionadoId.set(creadoId);
          this.busquedaFuncionalidades.set('');
        },
      });
    } finally {
      this.guardandoModulo.set(false);
    }
  }

  async cambiarActivoModulo(modulo: IConfigModulo, activo: boolean): Promise<void> {
    if (modulo.activo === activo) return;

    const anterior = modulo.activo;
    this.modulos.update((lista) =>
      lista.map((m) => (m.id === modulo.id ? { ...m, activo } : m))
    );

    try {
      const resp = await this.moduloService.updateModulo(modulo.id, { activo });
      if (!resp?.success) this.revertirActivo(modulo.id, anterior);
    } catch (error: any) {
      this.revertirActivo(modulo.id, anterior);
      this.autorizacionService.handleError428(error, {
        endpoint: 'modulos',
        metodoHttp: 'PATCH',
        body: { activo },
        params: { id: modulo.id },
        onSuccess: () => this.cargarTodo(),
      });
    }
  }

  private revertirActivo(moduloId: string, activoAnterior: boolean): void {
    this.modulos.update((lista) =>
      lista.map((m) => (m.id === moduloId ? { ...m, activo: activoAnterior } : m))
    );
  }

  async eliminarModulo(): Promise<void> {
    const modulo = this.moduloEdit();
    if (!modulo) return;

    this.guardandoModulo.set(true);
    try {
      const resp = await this.moduloService.deleteModulo(modulo.id);
      if (resp?.success) {
        this.cerrarModalesModulo();
        await this.cargarTodo();
      }
    } catch (error: any) {
      this.autorizacionService.handleError428(error, {
        endpoint: 'modulos',
        metodoHttp: 'DELETE',
        params: { id: modulo.id },
        closeModal: () => this.cerrarModalesModulo(),
        onSuccess: () => this.cargarTodo(),
      });
    } finally {
      this.guardandoModulo.set(false);
    }
  }

  // ── Reordenamiento de módulos (Paso 4) ────────────────────────────────

  onModuloDragStart(event: DragEvent, modulo: IConfigModulo): void {
    if (this.reordenandoModulo() || this.reorderModulosBloqueado()) {
      event.preventDefault();
      return;
    }

    this.dragModuloId.set(modulo.id);
    this.moduloDropId.set(null);
    event.dataTransfer?.setData('text/plain', modulo.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onModuloDragOver(event: DragEvent, modulo: IConfigModulo): void {
    if (!this.dragModuloId() || this.dragModuloId() === modulo.id) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.moduloDropId.set(modulo.id);
  }

  onModuloDragLeave(event: DragEvent, moduloId: string): void {
    if (this.moduloDropId() !== moduloId) return;
    const current = event.currentTarget as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    // Ignora la salida hacia un hijo del propio módulo (evita parpadeo).
    if (current && related && current.contains(related)) return;
    this.moduloDropId.set(null);
  }

  onModuloDragEnd(): void {
    this.dragModuloId.set(null);
    this.moduloDropId.set(null);
  }

  async onModuloDrop(event: DragEvent, destino: IConfigModulo): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    const draggedId = this.dragModuloId();
    this.onModuloDragEnd();
    if (!draggedId || draggedId === destino.id) return;
    if (this.reordenandoModulo() || this.reorderModulosBloqueado()) return;

    const origen = this.modulos().find((m) => m.id === draggedId);
    if (!origen || origen.orden === destino.orden) return;

    await this.reordenarModulo(draggedId, destino.orden);
  }

  private async reordenarModulo(id: string, nuevoOrden: number): Promise<void> {
    const snapshot = this.modulos();
    const payload = { id, nuevoOrden };

    this.aplicarReordenModuloLocal(id, nuevoOrden);
    this.reordenandoModulo.set(true);
    try {
      const resp = await this.moduloService.reorderModulo(payload);
      if (resp?.success) {
        await this.cargarTodo();
      } else {
        this.modulos.set(snapshot);
      }
    } catch (error: any) {
      this.modulos.set(snapshot);
      this.autorizacionService.handleError428(error, {
        endpoint: 'modulos/reorder',
        metodoHttp: 'PATCH',
        body: payload,
        onSuccess: () => this.cargarTodo(),
      });
    } finally {
      this.reordenandoModulo.set(false);
    }
  }

  /** Mueve el módulo al orden destino y desplaza a los demás como el backend. */
  private aplicarReordenModuloLocal(id: string, nuevoOrden: number): void {
    this.modulos.update((lista) => {
      const dragged = lista.find((m) => m.id === id);
      if (!dragged || dragged.orden === nuevoOrden) return lista;

      const ordenAnterior = dragged.orden;
      return lista.map((m) => {
        if (m.id === id) return { ...m, orden: nuevoOrden };
        if (ordenAnterior < nuevoOrden && m.orden > ordenAnterior && m.orden <= nuevoOrden) {
          return { ...m, orden: m.orden - 1 };
        }
        if (ordenAnterior > nuevoOrden && m.orden >= nuevoOrden && m.orden < ordenAnterior) {
          return { ...m, orden: m.orden + 1 };
        }
        return m;
      });
    });
  }

  // ── CRUD de funcionalidades (Paso 3) ────────────────────────────────────────

  abrirModalCrearFuncionalidad(): void {
    if (!this.modulos().length) return;
    this.nuevaFuncionalidad.set(true);
    this.funcionalidadEdit.set(null);
    this.formKeyFuncionalidad.update((key) => key + 1);
    this.abrirOverlay(this.upsertFuncionalidadModal?.nativeElement);
  }

  abrirModalEditarFuncionalidad(funcionalidad: IConfigFuncionalidad): void {
    this.nuevaFuncionalidad.set(false);
    this.funcionalidadEdit.set({ ...funcionalidad });
    this.formKeyFuncionalidad.update((key) => key + 1);
    this.abrirOverlay(this.upsertFuncionalidadModal?.nativeElement);
  }

  abrirModalEliminarFuncionalidad(funcionalidad: IConfigFuncionalidad): void {
    this.funcionalidadEdit.set({ ...funcionalidad });
    this.abrirOverlay(this.deleteFuncionalidadModal?.nativeElement);
  }

  cerrarModalesFuncionalidad(): void {
    this.cerrarOverlay(this.upsertFuncionalidadModal?.nativeElement);
    this.cerrarOverlay(this.deleteFuncionalidadModal?.nativeElement);
  }

  async guardarFuncionalidad(payload: ConfigFuncionalidadPayload): Promise<void> {
    const esNuevo = this.nuevaFuncionalidad();
    const original = this.funcionalidadEdit();
    const id = original?.id;
    if (!esNuevo && !id) return;

    // El orden solo se envía al crear o al mover de módulo; en una edición
    // normal se conserva para no desplazar la funcionalidad por un dato obsoleto.
    const cambioModulo = !esNuevo && !!original && payload.moduloId !== original.moduloId;
    const payloadSinOrden: Partial<ConfigFuncionalidadPayload> = { ...payload };
    if (!esNuevo && !cambioModulo) delete payloadSinOrden.orden;

    this.guardandoFuncionalidad.set(true);
    try {
      const resp = esNuevo
        ? await this.funcionalidadService.createFuncionalidad(payload)
        : await this.funcionalidadService.updateFuncionalidad(id!, payloadSinOrden);

      if (resp?.success) {
        this.cerrarModalesFuncionalidad();
        await this.cargarTodo();
        this.busquedaFuncionalidades.set('');
        this.seleccionarModuloSiExiste(payload.moduloId);
      }
    } catch (error: any) {
      this.autorizacionService.handleError428(error, {
        endpoint: 'config/funcionalidades',
        metodoHttp: esNuevo ? 'POST' : 'PATCH',
        body: payloadSinOrden,
        params: !esNuevo && id ? { id } : undefined,
        closeModal: () => this.cerrarModalesFuncionalidad(),
        onSuccess: async () => {
          await this.cargarTodo();
          this.busquedaFuncionalidades.set('');
          this.seleccionarModuloSiExiste(payload.moduloId);
        },
      });
    } finally {
      this.guardandoFuncionalidad.set(false);
    }
  }

  async cambiarActivoFuncionalidad(funcionalidad: IConfigFuncionalidad, activo: boolean): Promise<void> {
    if (funcionalidad.activo === activo) return;

    const anterior = funcionalidad.activo;
    this.funcionalidades.update((lista) =>
      lista.map((p) => (p.id === funcionalidad.id ? { ...p, activo } : p))
    );

    try {
      const resp = await this.funcionalidadService.updateFuncionalidad(funcionalidad.id, { activo });
      if (!resp?.success) this.revertirActivoFuncionalidad(funcionalidad.id, anterior);
    } catch (error: any) {
      this.revertirActivoFuncionalidad(funcionalidad.id, anterior);
      this.autorizacionService.handleError428(error, {
        endpoint: 'config/funcionalidades',
        metodoHttp: 'PATCH',
        body: { activo },
        params: { id: funcionalidad.id },
        onSuccess: () => this.cargarTodo(),
      });
    }
  }

  private revertirActivoFuncionalidad(funcionalidadId: string, activoAnterior: boolean): void {
    this.funcionalidades.update((lista) =>
      lista.map((p) => (p.id === funcionalidadId ? { ...p, activo: activoAnterior } : p))
    );
  }

  async eliminarFuncionalidad(): Promise<void> {
    const funcionalidad = this.funcionalidadEdit();
    if (!funcionalidad) return;

    this.guardandoFuncionalidad.set(true);
    try {
      const resp = await this.funcionalidadService.deleteFuncionalidad(funcionalidad.id);
      if (resp?.success) {
        this.cerrarModalesFuncionalidad();
        await this.cargarTodo();
      }
    } catch (error: any) {
      this.autorizacionService.handleError428(error, {
        endpoint: 'config/funcionalidades',
        metodoHttp: 'DELETE',
        params: { id: funcionalidad.id },
        closeModal: () => this.cerrarModalesFuncionalidad(),
        onSuccess: () => this.cargarTodo(),
      });
    } finally {
      this.guardandoFuncionalidad.set(false);
    }
  }

  // ── Reordenamiento de funcionalidades (Paso 4) ──────────────────────────────

  onFuncionalidadDragStart(event: DragEvent, funcionalidad: IConfigFuncionalidad): void {
    if (this.reordenandoFuncionalidad() || this.reorderFuncionalidadesBloqueado()) {
      event.preventDefault();
      return;
    }

    this.dragFuncionalidadId.set(funcionalidad.id);
    this.funcionalidadDropId.set(null);
    event.dataTransfer?.setData('text/plain', funcionalidad.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onFuncionalidadDragOver(event: DragEvent, funcionalidad: IConfigFuncionalidad): void {
    if (!this.dragFuncionalidadId() || this.dragFuncionalidadId() === funcionalidad.id) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.funcionalidadDropId.set(funcionalidad.id);
  }

  onFuncionalidadDragLeave(event: DragEvent, funcionalidadId: string): void {
    if (this.funcionalidadDropId() !== funcionalidadId) return;
    const current = event.currentTarget as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    // Ignora la salida hacia una celda de la propia fila (evita parpadeo).
    if (current && related && current.contains(related)) return;
    this.funcionalidadDropId.set(null);
  }

  onFuncionalidadDragEnd(): void {
    this.dragFuncionalidadId.set(null);
    this.funcionalidadDropId.set(null);
  }

  async onFuncionalidadDrop(event: DragEvent, destino: IConfigFuncionalidad): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    const draggedId = this.dragFuncionalidadId();
    this.onFuncionalidadDragEnd();
    if (!draggedId || draggedId === destino.id) return;
    if (this.reordenandoFuncionalidad() || this.reorderFuncionalidadesBloqueado()) return;

    const origen = this.funcionalidades().find((p) => p.id === draggedId);
    if (!origen || origen.moduloId !== destino.moduloId || origen.orden === destino.orden) return;

    await this.reordenarFuncionalidad(draggedId, destino.orden);
  }

  private async reordenarFuncionalidad(id: string, nuevoOrden: number): Promise<void> {
    const snapshot = this.funcionalidades();
    const payload = { id, nuevoOrden };

    this.aplicarReordenFuncionalidadLocal(id, nuevoOrden);
    this.reordenandoFuncionalidad.set(true);
    try {
      const resp = await this.funcionalidadService.reorderFuncionalidad(payload);
      if (resp?.success) {
        await this.cargarTodo();
      } else {
        this.funcionalidades.set(snapshot);
      }
    } catch (error: any) {
      this.funcionalidades.set(snapshot);
      this.autorizacionService.handleError428(error, {
        endpoint: 'config/funcionalidades/reorder',
        metodoHttp: 'PATCH',
        body: payload,
        onSuccess: () => this.cargarTodo(),
      });
    } finally {
      this.reordenandoFuncionalidad.set(false);
    }
  }

  /** Mueve la funcionalidad al orden destino dentro de su módulo. */
  private aplicarReordenFuncionalidadLocal(id: string, nuevoOrden: number): void {
    this.funcionalidades.update((lista) => {
      const dragged = lista.find((p) => p.id === id);
      if (!dragged || dragged.orden === nuevoOrden) return lista;

      const ordenAnterior = dragged.orden;
      const moduloId = dragged.moduloId;
      return lista.map((p) => {
        if (p.moduloId !== moduloId) return p;
        if (p.id === id) return { ...p, orden: nuevoOrden };
        if (ordenAnterior < nuevoOrden && p.orden > ordenAnterior && p.orden <= nuevoOrden) {
          return { ...p, orden: p.orden - 1 };
        }
        if (ordenAnterior > nuevoOrden && p.orden >= nuevoOrden && p.orden < ordenAnterior) {
          return { ...p, orden: p.orden + 1 };
        }
        return p;
      });
    });
  }

  private seleccionarModuloSiExiste(moduloId: string): void {
    if (moduloId && this.modulos().some((m) => m.id === moduloId)) {
      this.moduloSeleccionadoId.set(moduloId);
    }
  }

  private normalize(value: string): string {
    return (value || '').toLowerCase().trim();
  }
}
