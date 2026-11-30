import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, signal } from '@angular/core';
import { CustomIconComponent } from '../custom-icon/custom-icon.component';

/**
 * Icono de información discreto con burbuja flotante.
 *
 * La burbuja aparece al pasar el cursor y también se puede fijar con clic
 * (útil en pantallas táctiles). Se cierra al salir del área, al hacer clic
 * fuera o con Escape. Sin texto no renderiza nada, así que se puede colocar
 * siempre junto al campo y solo se muestra cuando hay descripción.
 */
@Component({
  selector: 'app-info-tooltip',
  standalone: true,
  imports: [CustomIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (texto()) {
      <span class="relative inline-flex shrink-0"
        (mouseenter)="hover.set(true)" (mouseleave)="hover.set(false)">
        <button type="button"
          class="inline-flex items-center justify-center size-5 rounded-full text-primary-light transition-colors hover:text-primary focus:outline-none focus-visible:ring-2 ring-primary"
          [attr.aria-label]="'Más información' + (titulo() ? ' sobre ' + titulo() : '')"
          [attr.aria-expanded]="visible()"
          aria-haspopup="true"
          (click)="toggle($event)">
          <app-custom-icon name="info" color="currentColor" [size]="15"></app-custom-icon>
        </button>

        @if (visible()) {
          <span role="tooltip"
            class="absolute left-0 top-full z-50 mt-2 w-64 max-w-[75vw] rounded-lg border border-primary-light bg-white px-3 py-2 text-[0.75rem] font-normal leading-snug text-primary-dark shadow-lg">
            <span class="absolute -top-1 left-2.5 size-2 rotate-45 border-l border-t border-primary-light bg-white"
              aria-hidden="true"></span>
            @if (titulo()) {
              <span class="mb-1 block font-semibold">{{ titulo() }}</span>
            }
            {{ texto() }}
          </span>
        }
      </span>
    }
  `,
})
export class InfoTooltipComponent {
  /** Descripción a mostrar; si viene vacía el icono no se renderiza. */
  texto = input<string>('');
  /** Encabezado opcional de la burbuja (p. ej. el nombre de la opción). */
  titulo = input<string>('');

  hover = signal(false);
  pinned = signal(false);

  visible = computed(() => !!(this.texto() || '').trim() && (this.hover() || this.pinned()));

  private readonly host = inject(ElementRef<HTMLElement>);

  toggle(event: Event): void {
    event.stopPropagation();
    this.pinned.update((v) => !v);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.pinned.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.pinned.set(false);
  }
}
