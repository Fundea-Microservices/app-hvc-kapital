import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MenuService } from '../../../../services/auth/menu.service';
import { IMenu } from '../../../../interfaces/auth';
import { ICarousel } from '../../../../interfaces/config';
import { UpsertMenuComponent } from '../../../auth/components/upsert-menu/upsert-menu';
import { CarouselPreviewComponent, CanalPreview } from '../../components/carousel-preview/carousel-preview';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { CarouselService } from '../../../../services/config/carousel.service';

const menuVacio = (): IMenu => ({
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

// ── Menús ────────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-menu-form-modal',
  standalone: true,
  imports: [UpsertMenuComponent],
  template: `
    <app-upsert-menu
      [menu]="menuActual()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      [esMenuPrincipal]="esMenuPrincipal()"
      [parentMenus]="parentesDisponibles()"
      [key]="key()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuFormModalComponent implements OnInit {
  private readonly menuService = inject(MenuService);

  menu = input<IMenu | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);
  esMenuPrincipal = input<boolean>(true);
  /** Lista externa opcional; si viene vacía se calcula desde el backend. */
  parentMenus = input<IMenu[]>([]);
  key = input<number>(0);

  save = output<Record<string, unknown>>();
  cancel = output<void>();

  private readonly todos = signal<IMenu[]>([]);

  readonly menuActual = computed<IMenu>(() => {
    const actual = this.menu();
    if (actual) return actual;
    return { ...menuVacio(), principal: this.esMenuPrincipal() };
  });

  /** Menús padre posibles: activos, sin el menú actual ni sus descendientes. */
  readonly padresDisponibles = computed<IMenu[]>(() => {
    const actualId = this.menu()?.id || null;
    const todos = this.todos();
    const excluidos = new Set<string>();

    if (actualId) {
      excluidos.add(actualId);
      let cambio = true;
      while (cambio) {
        cambio = false;
        for (const item of todos) {
          if (
            item.id &&
            !excluidos.has(item.id) &&
            item.parentMenuId &&
            excluidos.has(item.parentMenuId)
          ) {
            excluidos.add(item.id);
            cambio = true;
          }
        }
      }
    }

    return todos.filter(
      (item) => !!item.id && !excluidos.has(item.id) && item.activo !== false
    );
  });

  readonly parentesDisponibles = computed<IMenu[]>(() => {
    const externos = this.parentMenus();
    return externos.length > 0 ? externos : this.padresDisponibles();
  });

  async ngOnInit(): Promise<void> {
    const resp = await this.menuService.getMenus({ all: true });
    if (resp?.data) this.todos.set(resp.data);
  }

  alGuardar(menu: IMenu): void {
    // La acción del shell envía este valor directamente al endpoint
    // (forbidNonWhitelisted): solo se incluyen los campos del DTO del menú.
    const payload: Record<string, unknown> = {
      label: menu.label?.trim(),
      descripcion: menu.descripcion?.trim(),
      icono: menu.icono?.trim(),
      color: menu.color,
      pathApp: menu.pathApp?.trim(),
      pathWeb: menu.pathWeb?.trim(),
      principal: !!menu.principal,
      activo: !!menu.activo,
      parentMenuId: menu.principal ? null : menu.parentMenuId || null,
    };
    if (menu.orden !== undefined) payload['orden'] = menu.orden;
    this.save.emit(payload);
  }
}

// ── Vista previa del carrusel ────────────────────────────────────────────────

@Component({
  selector: 'app-dynamic-ui-carousel-preview-modal',
  standalone: true,
  imports: [CarouselPreviewComponent, CustomIconComponent],
  template: `
    <div class="space-y-4">
      <div class="inline-flex rounded-md border border-primary-light overflow-hidden text-sm">
        <button
          type="button"
          (click)="previewCanal.set('web')"
          class="inline-flex items-center gap-1.5 px-3 py-1.5"
          [class]="previewCanal() === 'web' ? 'bg-primary text-white' : 'bg-white text-primary-dark'"
        >
          <app-custom-icon
            name="monitor"
            [size]="14"
            [color]="previewCanal() === 'web' ? '#ffffff' : 'var(--hvc-primary-dark)'"
          />
          Web
        </button>
        <button
          type="button"
          (click)="previewCanal.set('app')"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 border-l border-primary-light"
          [class]="previewCanal() === 'app' ? 'bg-primary text-white' : 'bg-white text-primary-dark'"
        >
          <app-custom-icon
            name="smartphone"
            [size]="14"
            [color]="previewCanal() === 'app' ? '#ffffff' : 'var(--hvc-primary-dark)'"
          />
          App
        </button>
      </div>

      @if (previewCargando()) {
        <div class="py-10 text-center text-primary-light">Cargando vista previa...</div>
      } @else {
        <app-carousel-preview [slides]="previewSlides()" [canal]="previewCanal()" />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarouselPreviewModalComponent implements OnInit {
  private readonly carouselService = inject(CarouselService);

  nuevo = input<boolean>(false);
  isLoading = input<boolean>(false);

  save = output<unknown>();
  cancel = output<void>();

  readonly previewCanal = signal<CanalPreview>('web');
  readonly previewItems = signal<ICarousel[]>([]);
  readonly previewCargando = signal(false);

  readonly previewSlides = computed(() =>
    this.previewItems().filter((c) =>
      this.previewCanal() === 'web' ? c.visibleWeb : c.visibleApp
    )
  );

  async ngOnInit(): Promise<void> {
    this.previewCargando.set(true);
    try {
      const resp = await this.carouselService.getCarousels({
        all: true,
        activo: true,
        vigente: true,
      });
      this.previewItems.set(resp?.data || []);
    } finally {
      this.previewCargando.set(false);
    }
  }
}
