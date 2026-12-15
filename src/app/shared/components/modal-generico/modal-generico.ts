import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  input,
  output,
} from '@angular/core';
import { CustomIconComponent } from '../custom-icon/custom-icon.component';

/**
 * Modal genérico reutilizable.
 *
 * Encapsula el overlay, el encabezado con botón de cierre y el ancho máximo;
 * el contenido se proyecta con `<ng-content>`. Se cierra al pulsar el fondo,
 * el botón de cierre o Escape, y siempre emite `cerrar` para que el llamador
 * limpie su estado.
 *
 * Uso:
 * ```html
 * <app-modal-generico [abierto]="visible()" titulo="Editar columna"
 *   subtitulo="NOMBRE" ancho="lg" (cerrar)="visible.set(false)">
 *   …contenido…
 * </app-modal-generico>
 * ```
 */
@Component({
  selector: 'app-modal-generico',
  standalone: true,
  imports: [CustomIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (abierto()) {
      <div
        class="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
        (click)="cerrar.emit()">
        <div
          class="mt-10 w-full rounded-lg bg-white p-4 shadow-xl"
          [class.max-w-md]="ancho() === 'sm'"
          [class.max-w-2xl]="ancho() === 'md'"
          [class.max-w-4xl]="ancho() === 'lg'"
          [class.max-w-6xl]="ancho() === 'xl'"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="titulo()"
          (click)="$event.stopPropagation()">
          <header class="mb-3 flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h2 class="truncate text-base font-bold text-primary-dark">{{ titulo() }}</h2>
              @if (subtitulo()) {
                <p class="truncate text-xs text-primary-light">{{ subtitulo() }}</p>
              }
            </div>
            <button type="button" (click)="cerrar.emit()" aria-label="Cerrar"
              class="inline-flex size-8 shrink-0 items-center justify-center rounded border border-primary-light text-primary-dark transition hover:bg-hover">
              <app-custom-icon name="x" [size]="16"></app-custom-icon>
            </button>
          </header>

          <ng-content></ng-content>
        </div>
      </div>
    }
  `,
})
export class ModalGenericoComponent {
  /** Controla la visibilidad; el componente no guarda estado propio. */
  abierto = input(false);
  titulo = input('');
  subtitulo = input('');
  ancho = input<'sm' | 'md' | 'lg' | 'xl'>('lg');

  cerrar = output<void>();

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (this.abierto()) this.cerrar.emit();
  }
}
