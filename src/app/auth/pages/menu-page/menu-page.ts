import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { IMenu } from '../../../../interfaces/auth';
import { IPagination } from '../../../../interfaces/shared';
import type { ApiMetadata } from '../../../../interfaces/api-response';
import { MenuService } from '../../../../services/auth/menu.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { AuthService } from '../../../../services/auth/auth.service';
import { UpsertMenuComponent } from '../../components/upsert-menu/upsert-menu';
import { ModalAutorizacionComponent } from '../../components/modal-autorizacion/modal-autorizacion';

const emptyMenu: IMenu = {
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
};

@Component({
  selector: 'app-menu-page',
  standalone: true,
  imports: [RouterLink, CustomIconComponent, UpsertMenuComponent, PaginationComponent, ModalAutorizacionComponent],
  templateUrl: './menu-page.html',
  styleUrl: './menu-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class MenuPageComponent {
  menuService = inject(MenuService);
  autorizacionService = inject(AutorizacionService);
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);

  menusPrincipales = signal<IMenu[]>([]);
  submenus = signal<IMenu[]>([]);
  /** Todos los menús (sin paginar) para el selector de menú padre. */
  menusPadres = signal<IMenu[]>([]);

  /**
   * Opciones de menú padre: excluye el propio menú y sus descendientes (evita
   * ciclos) y los inactivos, salvo el padre actual.
   */
  readonly menusPadresDisponibles = computed<IMenu[]>(() => {
    const actual = this.menuEdit();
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
  });

  // Tabs and filters
  activeTab = signal<'menus' | 'submenus'>('menus');
  buscadorMenus = signal('');
  buscadorSubs = signal('');

  // Independent pagination states
  paginationMenus = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });
  paginationSubs = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });

  isLoadingMenus = signal(false);
  isLoadingSubs = signal(false);
  esMenuPrincipal = signal(true);

  nuevoMenu = signal(true);
  menuEdit = signal<IMenu>({ ...emptyMenu });
  guardando = signal(false);

  formKey = signal(Date.now());
  modal = signal({ titulo: 'Crear Menú', visible: false });

  @ViewChild('upsertModal', { static: true }) upsertModal!: ElementRef<HTMLDivElement>;
  @ViewChild('deleteModal', { static: true }) deleteModal!: ElementRef<HTMLDivElement>;

  async ngOnInit() {
    this.fetchData();
  }

  ngAfterViewInit() {
    this.initializePreline();
  }

  private initializePreline() {
    if (typeof window !== 'undefined' && (window as any).HSStaticMethods) {
      setTimeout(() => (window as any).HSStaticMethods.autoInit(), 100);
    }
  }

  async fetchData() {
    await Promise.all([
      this.fetchMenusPage(),
      this.fetchSubmenusPage(),
      this.fetchMenusPadres(),
    ]);
  }

  /** Lista completa de menús para el selector de menú padre (incluye submenús). */
  private async fetchMenusPadres() {
    const resp = await this.menuService.getMenus({
      page: 1,
      limit: 500,
      all: true,
    });
    if (resp?.success) this.menusPadres.set(resp.data || []);
  }

  private normalize(t: string): string { return (t || '').toLowerCase(); }

  getMenusPrincipalesPageSlice(): IMenu[] {
    return this.menusPrincipales() || [];
  }

  getSubmenusPageSlice(): IMenu[] {
    return this.submenus() || [];
  }

  private updateMenusPagination(meta?: ApiMetadata | null) {
    if (meta) this.paginationMenus.update(p => ({ ...p, totalItems: meta.total, page: meta.page, pageSize: meta.limit }));
  }

  private updateSubsPagination(meta?: ApiMetadata | null) {
    if (meta) this.paginationSubs.update(p => ({ ...p, totalItems: meta.total, page: meta.page, pageSize: meta.limit }));
  }

  onSearchMenus(term: string) {
    this.buscadorMenus.set(term);
    this.paginationMenus.update(p => ({ ...p, page: 1 }));
    this.fetchMenusPage();
  }

  onSearchSubs(term: string) {
    this.buscadorSubs.set(term);
    this.paginationSubs.update(p => ({ ...p, page: 1 }));
    this.fetchSubmenusPage();
  }

  onChangePageMenus(newPagination: IPagination) {
    this.paginationMenus.set(newPagination);
    this.fetchMenusPage();
  }

  onChangePageSubs(newPagination: IPagination) {
    this.paginationSubs.set(newPagination);
    this.fetchSubmenusPage();
  }

  // Tab switching helper to ensure consistent updates from template
  setActiveTab(tab: 'menus' | 'submenus') {
    this.activeTab.set(tab);
  }

  openUpsertModal(nuevo: boolean, menu: IMenu = emptyMenu) {
    this.formKey.set(Date.now());
    this.nuevoMenu.set(nuevo);
    this.menuEdit.set({ ...menu });
    this.modal.update(m => ({ ...m, titulo: nuevo ? 'Crear Menú' : 'Editar Menú', visible: true }));

    const modalEl = this.upsertModal.nativeElement;
    if ((window as any).HSOverlay) new (window as any).HSOverlay(modalEl).open();
    else {
      modalEl.classList.remove('hidden');
      modalEl.classList.add('pointer-events-auto');
    }
  }

  openCreateMenuPrincipal() {
    this.openUpsertModal(true, { ...emptyMenu, principal: true });
    this.esMenuPrincipal.set(true);
  }

  openCreateSubmenu() {
    this.openUpsertModal(true, { ...emptyMenu, principal: false });
    this.esMenuPrincipal.set(false);
  }

  openDeleteModal(menu: IMenu) {
    this.menuEdit.set({ ...menu });
    const modalEl = this.deleteModal.nativeElement;
    if ((window as any).HSOverlay) new (window as any).HSOverlay(modalEl).open();
    else {
      modalEl.classList.remove('hidden');
      modalEl.classList.add('pointer-events-auto');
    }
  }

  closeModal() {
    const modalEl = this.upsertModal.nativeElement;
    const modalDEl = this.deleteModal.nativeElement;
    if ((window as any).HSOverlay) {
      (window as any).HSOverlay.close(modalEl);
      (window as any).HSOverlay.close(modalDEl);
    } else {
      modalEl.classList.add('hidden');
      modalEl.classList.remove('open', 'pointer-events-auto');
      modalDEl.classList.add('hidden');
      modalDEl.classList.remove('open', 'pointer-events-auto');
    }
  }

  /**
   * Valida que el menú padre no sea el propio menú ni genere un ciclo en la
   * jerarquía (el padre es el propio menú o uno de sus descendientes).
   */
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

    // Recorrer la cadena de ancestros del padre propuesto: si aparece el menú
    // actual, asignarlo como padre crearía un ciclo.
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

  async upsertMenu(menu: IMenu) {
    const errorJerarquia = this.validarJerarquiaMenu(menu);
    if (errorJerarquia) {
      this.toastr.error(errorJerarquia, 'Menú inválido');
      return;
    }

    this.guardando.set(true);
    try {
      if (!menu.id) await this.createMenu(menu);
      else await this.updateMenu(menu);
    } finally {
      this.guardando.set(false);
    }
  }

  async createMenu(menu: IMenu) {
    const { id, created_at, updated_at, deleted_at, ...payload } = menu;
    try {
      const resp = await this.menuService.createMenu(payload as any);
      if (resp?.success) {
        const nuevoMenu = resp.data;
        if (menu.principal) {
          this.menusPrincipales.update(menus => [nuevoMenu, ...menus]);
          this.paginationMenus.update(p => ({ ...p, totalItems: p.totalItems + 1 }));
        } else {
          this.submenus.update(subs => [nuevoMenu, ...subs]);
          this.paginationSubs.update(p => ({ ...p, totalItems: p.totalItems + 1 }));
        }
        void this.fetchMenusPadres();
        this.closeModal();
        this.menuEdit.set({ ...emptyMenu });
        this.nuevoMenu.set(true);
      }
    } catch (error: any) {
      if (error.status === 428) {
        this.closeModal();
        const d = error.error?.requiresAuth ? error.error : { requiresAuth: true, permisoId: error.error?.permisoId || '', permisoCodigo: error.error?.permisoCodigo || '' };
        this.autorizacionService.ejecutarConCallbacks(
          { endpoint: 'auth/menus', metodoHttp: 'POST', body: payload },
          {
            onSuccess: () => {
              void this.authService.refrescarAccesosActuales();
              this.fetchData();
              this.menuEdit.set({ ...emptyMenu });
              this.nuevoMenu.set(true);
            }
          },
          d
        );
      }
    }
  }

  async updateMenu(menu: IMenu) {
    try {
      const resp = await this.menuService.updateMenu(menu);
      if (resp?.success) {
        const menuActualizado = resp.data;
        if (menu.principal) {
          this.menusPrincipales.update(menus =>
            menus.map(m => m.id === menuActualizado.id ? menuActualizado : m)
          );
        } else {
          this.submenus.update(subs =>
            subs.map(s => s.id === menuActualizado.id ? menuActualizado : s)
          );
        }
        void this.fetchMenusPadres();
        this.closeModal();
      }
    } catch (error: any) {
      if (error.status === 428) {
        this.closeModal();
        const d = error.error?.requiresAuth ? error.error : { requiresAuth: true, permisoId: error.error?.permisoId || '', permisoCodigo: error.error?.permisoCodigo || '' };
        this.autorizacionService.ejecutarConCallbacks(
          { endpoint: 'auth/menus', metodoHttp: 'PUT', body: menu, params: { id: menu.id! } },
          {
            onSuccess: () => {
              void this.authService.refrescarAccesosActuales();
              this.fetchData();
            }
          },
          d
        );
      }
    }
  }

  async deleteMenu(menu: IMenu) {
    try {
      const resp = await this.menuService.deleteMenu(menu.id || '');
      if (resp?.success) {
        if (menu.principal) await this.fetchMenusPage(); else await this.fetchSubmenusPage();
        void this.fetchMenusPadres();
        this.closeModal();
        this.menuEdit.set({ ...emptyMenu });
        this.nuevoMenu.set(true);
      }
    } catch (error: any) {
      if (error.status === 428) {
        this.closeModal();
        const d = error.error?.requiresAuth ? error.error : { requiresAuth: true, permisoId: error.error?.permisoId || '', permisoCodigo: error.error?.permisoCodigo || '' };
        this.autorizacionService.ejecutarConCallbacks(
          { endpoint: 'auth/menus', metodoHttp: 'DELETE', params: { id: menu.id! } },
          {
            onSuccess: () => {
              void this.authService.refrescarAccesosActuales();
              this.fetchData();
              this.menuEdit.set({ ...emptyMenu });
              this.nuevoMenu.set(true);
            }
          },
          d
        );
      }
    }
  }

  onToggleActivo(menu: IMenu, activo: boolean) {
    const updated: IMenu = { ...menu, activo } as IMenu;
    this.updateMenu(updated);
  }

  private async fetchMenusPage() {
    if (this.isLoadingMenus()) return;
    this.isLoadingMenus.set(true);
    const { page, pageSize } = this.paginationMenus();
    const resp = await this.menuService.getMenus({ page, limit: pageSize, busqueda: this.buscadorMenus(), principal: true });
    if (resp?.success) {
      const data = resp.data || [];
      this.menusPrincipales.set(data);
      this.updateMenusPagination(resp.metadata);
      // Fallback cuando el API no envía metadata: usar longitud del arreglo
      if (!resp.metadata) {
        this.paginationMenus.update(p => ({ ...p, totalItems: data.length }));
      }
      setTimeout(() => (window as any).HSStaticMethods?.autoInit(), 100);
    }
    this.isLoadingMenus.set(false);
  }

  private async fetchSubmenusPage() {
    if (this.isLoadingSubs()) return;
    this.isLoadingSubs.set(true);
    const { page, pageSize } = this.paginationSubs();
    const resp = await this.menuService.getMenus({ page, limit: pageSize, busqueda: this.buscadorSubs(), principal: false });
    if (resp?.success) {
      const data = resp.data || [];
      this.submenus.set(data);
      this.updateSubsPagination(resp.metadata);
      // Fallback cuando el API no envía metadata: usar longitud del arreglo
      if (!resp.metadata) {
        this.paginationSubs.update(p => ({ ...p, totalItems: data.length }));
      }
      setTimeout(() => (window as any).HSStaticMethods?.autoInit(), 100);
    }
    this.isLoadingSubs.set(false);
  }
}
