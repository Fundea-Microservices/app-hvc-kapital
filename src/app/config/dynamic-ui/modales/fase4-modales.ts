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
      [parentMenus]="parentMenus()"
      [key]="key()"
      (save)="alGuardar($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuFormModalComponent {
  menu = input<IMenu | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);
  esMenuPrincipal = input<boolean>(true);
  parentMenus = input<IMenu[]>([]);
  key = input<number>(0);

  save = output<IMenu>();
  cancel = output<void>();

  readonly menuActual = computed<IMenu>(() => {
    const actual = this.menu();
    if (actual) return actual;
    return { ...menuVacio(), principal: this.esMenuPrincipal() };
  });

  alGuardar(menu: IMenu): void {
    this.save.emit(menu);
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
