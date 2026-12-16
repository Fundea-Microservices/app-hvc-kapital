import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { DynamicUiModalHostComponent } from '../components/dynamic-modal-host/dynamic-modal-host';
import { IMenu } from '../../../../interfaces/auth';
import { IPagination } from '../../../../interfaces/shared';
import type { ApiMetadata } from '../../../../interfaces/api-response';
import { MenuService } from '../../../../services/auth/menu.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { AuthService } from '../../../../services/auth/auth.service';
import { UiCuerpo, UiEventoGuardarModal, UiSolicitudModal } from '../models/dynamic-ui.models';

const emptyMenu = (): IMenu => ({
  id: '',
  label: '',
  descripcion: '',
  icono: '',
  color: '',
  pathApp: '',
  pathWeb: '',
  principal: true,
  activo: true,
  created_at: new Date(),
});

@Component({
  selector: 'app-dynamic-ui-menus-tabs',
  standalone: true,
  imports: [
    CustomIconComponent,
    PaginationComponent,
    DynamicUiModalHostComponent,
  ],
  templateUrl: './menus-tabs.component.html',
  styleUrl: './menus-tabs.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenusTabsComponent implements OnInit {
  cuerpo = input<UiCuerpo | null>(null);

  private readonly menuService = inject(MenuService);
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  readonly autorizacionService = inject(AutorizacionService);
  private readonly modalHost = viewChild(DynamicUiModalHostComponent);

  menusPrincipales = signal<IMenu[]>([]);
  submenus = signal<IMenu[]>([]);
  menusPadres = signal<IMenu[]>([]);

  activeTab = signal<'menus' | 'submenus'>('menus');
  buscadorMenus = signal('');
  buscadorSubs = signal('');

  paginationMenus = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });
  paginationSubs = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });

  isLoadingMenus = signal(false);
  isLoadingSubs = signal(false);

  nuevoMenu = signal(true);
  esMenuPrincipal = signal(true);
  menuEdit = signal<IMenu>(emptyMenu());
  guardando = signal(false);
  formKey = signal(Date.now());

  solicitudModal = signal<UiSolicitudModal | null>(null);
  mostrarEliminar = signal(false);

  readonly tituloModal = computed(() =>
    this.nuevoMenu() ? 'Crear Menú' : 'Editar Menú'
  );

  async ngOnInit(): Promise<void> {
    await this.fetchData();
  }

  async fetchData(): Promise<void> {
    await Promise.all([
      this.fetchMenusPage(),
      this.fetchSubmenusPage(),
      this.fetchMenusPadres(),
    ]);
  }

  private async fetchMenusPadres(): Promise<void> {
    const resp = await this.menuService.getMenus({
      page: 1,
      limit: 500,
      all: true,
    });
    if (resp?.success) this.menusPadres.set(resp.data || []);
  }

  private updateMenusPagination(meta?: ApiMetadata | null): void {
    if (meta) {
      this.paginationMenus.update((p) => ({
        ...p,
        totalItems: meta.total,
        page: meta.page,
        pageSize: meta.limit,
      }));
    }
  }

  private updateSubsPagination(meta?: ApiMetadata | null): void {
    if (meta) {
      this.paginationSubs.update((p) => ({
        ...p,
        totalItems: meta.total,
        page: meta.page,
        pageSize: meta.limit,
      }));
    }
  }

  onSearchMenus(term: string): void {
    this.buscadorMenus.set(term);
    this.paginationMenus.update((p) => ({ ...p, page: 1 }));
    void this.fetchMenusPage();
  }

  onSearchSubs(term: string): void {
    this.buscadorSubs.set(term);
    this.paginationSubs.update((p) => ({ ...p, page: 1 }));
    void this.fetchSubmenusPage();
  }

  onChangePageMenus(nueva: IPagination): void {
    this.paginationMenus.set(nueva);
    void this.fetchMenusPage();
  }

  onChangePageSubs(nueva: IPagination): void {
    this.paginationSubs.set(nueva);
    void this.fetchSubmenusPage();
  }

  setActiveTab(tab: 'menus' | 'submenus'): void {
    this.activeTab.set(tab);
  }

  /** Padres disponibles: excluye el propio menú, sus descendientes y los inactivos. */
  padresDisponibles(actual: IMenu): IMenu[] {
    const todos = this.menusPadres();
    const excluir = new Set<string>();

    if (actual.id) {
      excluir.add(actual.id);
      let cambio = true;
      while (cambio) {
        cambio = false;
        for (const menu of todos) {
          const id = menu.id ?? '';
          if (menu.parentMenuId && excluir.has(menu.parentMenuId) && !excluir.has(id)) {
            excluir.add(id);
            cambio = true;
          }
        }
      }
    }

    return todos.filter(
      (menu) =>
        !excluir.has(menu.id ?? '') &&
        (menu.activo || menu.id === (actual.parentMenuId ?? ''))
    );
  }

  abrirCrear(principal: boolean): void {
    this.esMenuPrincipal.set(principal);
    this.nuevoMenu.set(true);
    const menu: IMenu = { ...emptyMenu(), principal };
    this.menuEdit.set(menu);
    this.abrirModal(menu);
  }

  abrirEditar(menu: IMenu): void {
    this.esMenuPrincipal.set(menu.principal ?? true);
    this.nuevoMenu.set(false);
    this.menuEdit.set({ ...menu });
    this.abrirModal(menu);
  }

  private abrirModal(menu: IMenu): void {
    this.formKey.set(Date.now());
    this.solicitudModal.set({
      codigo: 'MODAL_MENU',
      contexto: {
        accion: null,
        fila: this.nuevoMenu() ? undefined : ({ ...menu } as Record<string, unknown>),
        pantalla: null,
        filtros: {},
        parametros: {},
        datos: {
          menu: { ...menu },
          nuevo: this.nuevoMenu(),
          esMenuPrincipal: this.esMenuPrincipal(),
          parentMenus: this.padresDisponibles(menu),
          key: this.formKey(),
        },
      },
    });
  }

  cerrarModal(): void {
    this.solicitudModal.set(null);
  }

  async guardarDesdeModal(evento: UiEventoGuardarModal): Promise<void> {
    const menu = evento.valor as IMenu;
    const errorJerarquia = this.validarJerarquiaMenu(menu);
    if (errorJerarquia) {
      this.toastr.error(errorJerarquia, 'Menú inválido');
      return;
    }

    this.modalHost()?.establecerCargando(true);
    this.guardando.set(true);
    try {
      if (!menu.id) await this.createMenu(menu);
      else await this.updateMenu(menu);
    } finally {
      this.guardando.set(false);
      this.modalHost()?.establecerCargando(false);
    }
  }

  private validarJerarquiaMenu(menu: IMenu): string | null {
    const parentId = menu.principal ? null : menu.parentMenuId ?? null;
    if (!parentId) return null;

    if (menu.id && parentId === menu.id) {
      return 'Un menú no puede ser su propio padre.';
    }

    const porId = new Map<string, IMenu>();
    for (const item of this.menusPadres()) {
      if (item.id) porId.set(item.id, item);
    }

    const visitados = new Set<string>();
    let actualId: string | null | undefined = parentId;
    while (actualId && !visitados.has(actualId)) {
      if (menu.id && actualId === menu.id) {
        return 'El menú padre seleccionado es un submenú del menú actual; se generaría un ciclo jerárquico.';
      }
      visitados.add(actualId);
      actualId = porId.get(actualId)?.parentMenuId ?? null;
    }

    return null;
  }

  private payloadMenu(menu: IMenu): Record<string, unknown> {
    const { label, descripcion, color, icono, pathApp, pathWeb, principal, activo, parentMenuId, orden } = menu;
    return {
      label,
      descripcion,
      color,
      icono,
      pathApp,
      pathWeb,
      principal,
      activo,
      parentMenuId: principal || !parentMenuId ? null : parentMenuId,
      ...(orden !== undefined ? { orden } : {}),
    };
  }

  async createMenu(menu: IMenu): Promise<void> {
    const payload = this.payloadMenu(menu);
    try {
      const resp = await this.menuService.createMenu(payload as any);
      if (resp?.success) {
        this.cerrarModal();
        this.menuEdit.set(emptyMenu());
        this.nuevoMenu.set(true);
        await this.fetchData();
      }
    } catch (error: any) {
      this.manejar428(error, {
        endpoint: 'auth/menus',
        metodoHttp: 'POST',
        body: payload,
        onSuccess: () => {
          void this.authService.refrescarAccesosActuales();
          void this.fetchData();
        },
      });
    }
  }

  async updateMenu(menu: IMenu): Promise<void> {
    const payload = this.payloadMenu(menu);
    try {
      const resp = await this.menuService.updateMenu(menu);
      if (resp?.success) {
        this.cerrarModal();
        await this.fetchData();
      }
    } catch (error: any) {
      this.manejar428(error, {
        endpoint: 'auth/menus',
        metodoHttp: 'PUT',
        body: payload,
        params: { id: menu.id || '' },
        onSuccess: () => {
          void this.authService.refrescarAccesosActuales();
          void this.fetchData();
        },
      });
    }
  }

  async onToggleActivo(menu: IMenu, activo: boolean): Promise<void> {
    await this.updateMenu({ ...menu, activo } as IMenu);
  }

  abrirEliminar(menu: IMenu): void {
    this.menuEdit.set({ ...menu });
    this.mostrarEliminar.set(true);
  }

  cerrarEliminar(): void {
    this.mostrarEliminar.set(false);
  }

  async deleteMenu(menu: IMenu): Promise<void> {
    try {
      const resp = await this.menuService.deleteMenu(menu.id || '');
      if (resp?.success) {
        this.cerrarEliminar();
        this.menuEdit.set(emptyMenu());
        this.nuevoMenu.set(true);
        await this.fetchData();
      }
    } catch (error: any) {
      this.manejar428(error, {
        endpoint: 'auth/menus',
        metodoHttp: 'DELETE',
        params: { id: menu.id || '' },
        onSuccess: () => {
          void this.authService.refrescarAccesosActuales();
          void this.fetchData();
        },
      });
    }
  }

  private manejar428(
    error: any,
    contexto: {
      endpoint: string;
      metodoHttp: string;
      body?: any;
      params?: Record<string, string>;
      onSuccess?: () => void;
    }
  ): void {
    this.autorizacionService.handleError428(error, {
      ...contexto,
      closeModal: () => {
        this.cerrarModal();
        this.cerrarEliminar();
      },
    });
  }

  private async fetchMenusPage(): Promise<void> {
    if (this.isLoadingMenus()) return;
    this.isLoadingMenus.set(true);
    const { page, pageSize } = this.paginationMenus();
    const resp = await this.menuService.getMenus({
      page,
      limit: pageSize,
      busqueda: this.buscadorMenus(),
      principal: true,
    });
    if (resp?.success) {
      const data = resp.data || [];
      this.menusPrincipales.set(data);
      this.updateMenusPagination(resp.metadata);
      if (!resp.metadata) {
        this.paginationMenus.update((p) => ({ ...p, totalItems: data.length }));
      }
    }
    this.isLoadingMenus.set(false);
  }

  private async fetchSubmenusPage(): Promise<void> {
    if (this.isLoadingSubs()) return;
    this.isLoadingSubs.set(true);
    const { page, pageSize } = this.paginationSubs();
    const resp = await this.menuService.getMenus({
      page,
      limit: pageSize,
      busqueda: this.buscadorSubs(),
      principal: false,
    });
    if (resp?.success) {
      const data = resp.data || [];
      this.submenus.set(data);
      this.updateSubsPagination(resp.metadata);
      if (!resp.metadata) {
        this.paginationSubs.update((p) => ({ ...p, totalItems: data.length }));
      }
    }
    this.isLoadingSubs.set(false);
  }
}
