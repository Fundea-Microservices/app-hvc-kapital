import {
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  ElementRef,
  OnDestroy,
  ViewContainerRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { DynamicUiRegistry } from '../../registry/dynamic-ui.registry';
import {
  UiEventoGuardarModal,
  UiSolicitudModal,
} from '../../models/dynamic-ui.models';

interface Suscripcion {
  unsubscribe?: () => void;
}

/**
 * Host único de overlays para modales registrados en `DYNAMIC_UI_MODALES`.
 *
 * Monta dinámicamente el componente declarado en `solicitud.codigo`, le aplica
 * los inputs (por defecto `nuevo`/`isLoading` más el mapeo del registro), y
 * escucha sus salidas `save` y `cancel`. El guardado lo resuelve el padre
 * (`dynamic-screen-page`) con el endpoint/método de la acción.
 */
@Component({
  selector: 'app-dynamic-ui-modal-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #overlay
      [id]="overlayId()"
      class="hs-overlay hidden size-full fixed top-0 start-0 z-80 overflow-x-hidden overflow-y-auto pointer-events-none"
      role="dialog"
      tabindex="-1"
      [attr.aria-labelledby]="overlayId() + '-label'"
    >
      <div
        [class]="'hs-overlay-open:mt-7 hs-overlay-open:opacity-100 hs-overlay-open:duration-500 mt-0 opacity-0 ease-out transition-all sm:w-full m-3 h-[calc(100%-56px)] sm:mx-auto ' + anchoClase()"
      >
        <div
          class="max-h-full overflow-hidden flex flex-col bg-white shadow-2xs rounded-xl pointer-events-auto border border-primary-light"
        >
          <div class="flex justify-between items-center py-3 px-4 border-b border-primary-light">
            <h3 [id]="overlayId() + '-label'" class="font-bold text-primary-dark">
              {{ titulo() }}
            </h3>
            <button
              type="button"
              (click)="cerrar()"
              class="size-8 inline-flex justify-center items-center rounded-full bg-hover"
              aria-label="Cerrar"
            >
              <span class="sr-only">Cerrar</span>
              <svg
                class="shrink-0 size-4"
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M18 6 6 18"></path>
                <path d="m6 6 12 12"></path>
              </svg>
            </button>
          </div>
          <div class="p-4 overflow-y-auto">
            <div #contenedor></div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DynamicUiModalHostComponent implements OnDestroy {
  private readonly registry = inject(DynamicUiRegistry);
  private readonly toastr = inject(ToastrService);

  private readonly overlay = viewChild<ElementRef<HTMLDivElement>>('overlay');
  private readonly contenedor = viewChild('contenedor', { read: ViewContainerRef });

  /** Solicitud activa; al pasar a `null` el host destruye y cierra el modal. */
  solicitud = input<UiSolicitudModal | null>(null);
  /** Id del overlay; permite hosts locales en componentes especiales. */
  overlayId = input<string>('hs-dynamic-ui-modal');

  /** Emitido cuando el modal registrado emite `save`. */
  guardar = output<UiEventoGuardarModal>();
  /** Emitido al cerrar el modal (botón, `cancel` del hijo o error de registro). */
  cerrado = output<void>();

  readonly titulo = signal('');
  readonly anchoClase = signal('sm:max-w-lg');

  private componenteRef: ComponentRef<unknown> | null = null;
  private suscripciones: Suscripcion[] = [];

  constructor() {
    effect(() => {
      const solicitud = this.solicitud();
      const contenedor = this.contenedor();

      untracked(() => {
        if (!contenedor) return;

        if (!solicitud) {
          this.destruirComponente();
          this.ocultarOverlay();
          return;
        }

        this.montar(solicitud, contenedor);
      });
    });
  }

  ngOnDestroy(): void {
    this.destruirComponente();
    this.ocultarOverlay();
  }

  /** Cierra el modal activo y notifica al padre. */
  cerrar(): void {
    this.destruirComponente();
    this.ocultarOverlay();
    this.cerrado.emit();
  }

  /** Actualiza `isLoading` en el componente montado, si lo declara. */
  establecerCargando(cargando: boolean): void {
    const ref = this.componenteRef;
    if (!ref) return;
    try {
      ref.setInput('isLoading', cargando);
      ref.changeDetectorRef.detectChanges();
    } catch {
      // El componente no declara input isLoading.
    }
  }

  private montar(solicitud: UiSolicitudModal, contenedor: ViewContainerRef): void {
    this.destruirComponente();

    const entrada = this.registry.obtenerModal(solicitud.codigo);
    if (!entrada) {
      this.toastr.error(
        `No hay un modal registrado para "${solicitud.codigo}".`,
        'Configuración inválida'
      );
      this.cerrar();
      return;
    }

    this.anchoClase.set(entrada.anchoClase || 'sm:max-w-lg');

    const ref = contenedor.createComponent(entrada.componente);
    this.componenteRef = ref;

    const entradas: Record<string, unknown> = {
      nuevo: !solicitud.contexto.fila,
      isLoading: false,
      ...(entrada.inputs?.(solicitud.contexto) ?? {}),
      ...(solicitud.contexto.datos ?? {}),
    };

    for (const [clave, valor] of Object.entries(entradas)) {
      try {
        ref.setInput(clave, valor);
      } catch {
        // El componente no declara ese input; se ignora.
      }
    }

    const instancia = ref.instance as Record<string, unknown>;
    this.suscribir(instancia['save'], (valor) =>
      this.guardar.emit({ valor, solicitud })
    );
    this.suscribir(instancia['cancel'], () => this.cerrar());

    this.titulo.set(this.resolverTitulo(solicitud, entrada.titulo));
    ref.changeDetectorRef.detectChanges();
    this.mostrarOverlay();
  }

  private resolverTitulo(
    solicitud: UiSolicitudModal,
    tituloEntrada: string | ((contexto: UiSolicitudModal['contexto']) => string) | undefined
  ): string {
    if (solicitud.titulo) return solicitud.titulo;
    if (typeof tituloEntrada === 'function') {
      return tituloEntrada(solicitud.contexto);
    }
    if (tituloEntrada) return tituloEntrada;
    return solicitud.codigo
      .replace(/^MODAL_/i, '')
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/^\w/, (letra) => letra.toUpperCase());
  }

  private suscribir(origen: unknown, siguiente: (valor: unknown) => void): void {
    const observable = origen as
      | { subscribe?: (fn: (valor: unknown) => void) => Suscripcion }
      | undefined;
    const sub = observable?.subscribe?.(siguiente);
    if (sub) this.suscripciones.push(sub);
  }

  private destruirComponente(): void {
    for (const sub of this.suscripciones) {
      sub.unsubscribe?.();
    }
    this.suscripciones = [];
    this.componenteRef?.destroy();
    this.componenteRef = null;
  }

  private mostrarOverlay(): void {
    const el = this.overlay()?.nativeElement;
    if (!el) return;

    if ((window as any).HSOverlay) {
      new (window as any).HSOverlay(el).open();
    } else {
      el.classList.remove('hidden');
      el.classList.add('pointer-events-auto', 'open');
    }
  }

  private ocultarOverlay(): void {
    const el = this.overlay()?.nativeElement;
    if (!el) return;

    if ((window as any).HSOverlay) {
      (window as any).HSOverlay.close(el);
    } else {
      el.classList.add('hidden');
      el.classList.remove('pointer-events-auto', 'open');
    }
  }
}
