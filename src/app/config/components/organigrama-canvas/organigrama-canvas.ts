import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import {
  AristaOrganigramaVm,
  LeyendaLinea,
  LeyendaNivel,
  NodoOrganigramaVm,
  TEMA_HVC,
  trazarArista,
} from '../../utils/organigrama.utils';

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 2.5;
const ZOOM_PASO = 1.15;
/** Holgura del ajuste inicial y tope de ampliación: árboles pequeños se ven grandes. */
const MARGEN_AJUSTE = 24;
const ESCALA_MAXIMA_AJUSTE = 1.3;
const ANCHO_PREVIEW = 264;
const ALTO_PREVIEW_ESTIMADO = 200;

/**
 * Lienzo del organigrama: dibuja nodos HTML y conectores SVG sobre un espacio
 * común, con zoom, paneo y ajuste a pantalla. No conoce el API: recibe el grafo
 * ya calculado por `construirGrafo` y emite las acciones del nodo.
 */
@Component({
  selector: 'app-organigrama-canvas',
  standalone: true,
  imports: [CustomIconComponent],
  templateUrl: './organigrama-canvas.html',
  styleUrl: './organigrama-canvas.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganigramaCanvasComponent {
  nodos = input<NodoOrganigramaVm[]>([]);
  aristas = input<AristaOrganigramaVm[]>([]);
  limites = input<{ ancho: number; alto: number }>({ ancho: 0, alto: 0 });

  leyendaNiveles = input<LeyendaNivel[]>([]);
  leyendaLineas = input<LeyendaLinea[]>([]);

  cargando = input<boolean>(false);
  seleccionId = input<string | null>(null);
  /** Cambia cuando se debe centrar el nodo indicado (sin alterar el zoom). */
  enfocarId = input<string | null>(null);
  aviso = input<string>('');

  seleccionar = output<string>();

  readonly zoom = signal(1);
  readonly pan = signal({ x: 0, y: 0 });
  readonly arrastrando = signal(false);

  /** Vista previa flotante de la tarjeta bajo el puntero. */
  readonly nodoPreview = signal<NodoOrganigramaVm | null>(null);
  readonly posicionPreview = signal<{ x: number; y: number } | null>(null);
  readonly tamanoPreview = { ancho: ANCHO_PREVIEW, alto: ALTO_PREVIEW_ESTIMADO };

  private readonly viewport = viewChild<ElementRef<HTMLDivElement>>('viewport');

  /** Si el usuario movió el lienzo, el re-graficado conserva su zoom y paneo. */
  private usuarioInteractuo = false;

  readonly nodoSeleccionado = computed<NodoOrganigramaVm | null>(() => {
    const id = this.seleccionId();
    if (!id) return null;
    return this.nodos().find((nodo) => nodo.id === id) ?? null;
  });

  readonly transformacion = computed(() => {
    const { x, y } = this.pan();
    return `translate(${x}px, ${y}px) scale(${this.zoom()})`;
  });

  readonly porcentajeZoom = computed(() => Math.round(this.zoom() * 100));

  constructor() {
    // Primer dibujo y re-graficado sin interacción previa: se ajusta a la vista.
    effect(() => {
      const nodos = this.nodos();
      const limites = this.limites();
      const viewport = this.viewport();
      if (!viewport || !nodos.length || !limites.ancho || this.usuarioInteractuo) return;
      queueMicrotask(() => this.ajustar(false));
    });

    effect(() => {
      const id = this.enfocarId();
      const nodos = this.nodos();
      const viewport = this.viewport();
      if (!id || !viewport || !nodos.length) return;
      queueMicrotask(() => this.centrarEn(id));
    });
  }

  // ── Zoom y paneo ─────────────────────────────────────────────────────────

  acercar(): void {
    this.aplicarZoom(this.zoom() * ZOOM_PASO);
  }

  alejar(): void {
    this.aplicarZoom(this.zoom() / ZOOM_PASO);
  }

  restablecerZoom(): void {
    this.aplicarZoom(1);
  }

  ajustar(marcarInteraccion = true): void {
    const viewport = this.viewport()?.nativeElement;
    const limites = this.limites();
    if (!viewport || !limites.ancho || !limites.alto) return;

    const disponibleAncho = Math.max(1, viewport.clientWidth - MARGEN_AJUSTE * 2);
    const disponibleAlto = Math.max(1, viewport.clientHeight - MARGEN_AJUSTE * 2);
    const escala = Math.min(
      disponibleAncho / limites.ancho,
      disponibleAlto / limites.alto,
      ESCALA_MAXIMA_AJUSTE
    );
    const zoom = this.limitarZoom(escala);

    this.zoom.set(zoom);
    this.pan.set({
      x: Math.max(0, (viewport.clientWidth - limites.ancho * zoom) / 2),
      y: Math.max(0, (viewport.clientHeight - limites.alto * zoom) / 2),
    });
    if (marcarInteraccion) this.usuarioInteractuo = true;
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.onSalirNodo();
    const viewport = this.viewport()?.nativeElement;
    if (!viewport) return;

    const anterior = this.zoom();
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    const nuevo = this.limitarZoom(anterior * factor);
    if (nuevo === anterior) return;

    const rect = viewport.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const pan = this.pan();

    this.pan.set({
      x: mx - (mx - pan.x) * (nuevo / anterior),
      y: my - (my - pan.y) * (nuevo / anterior),
    });
    this.zoom.set(nuevo);
    this.usuarioInteractuo = true;
  }

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const objetivo = event.target as HTMLElement | null;
    if (objetivo?.closest('[data-nodo]')) return;
    this.onSalirNodo();

    const viewport = this.viewport()?.nativeElement;
    viewport?.setPointerCapture?.(event.pointerId);
    this.arrastrando.set(true);
    this.puntoArrastre = { x: event.clientX, y: event.clientY };
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.arrastrando() || !this.puntoArrastre) return;
    const deltaX = event.clientX - this.puntoArrastre.x;
    const deltaY = event.clientY - this.puntoArrastre.y;
    this.puntoArrastre = { x: event.clientX, y: event.clientY };
    this.pan.update((pan) => ({ x: pan.x + deltaX, y: pan.y + deltaY }));
    this.usuarioInteractuo = true;
  }

  onPointerUp(): void {
    this.arrastrando.set(false);
    this.puntoArrastre = null;
  }

  // ── Interacción con nodos ────────────────────────────────────────────────

  onSeleccionar(nodo: NodoOrganigramaVm, event: MouseEvent): void {
    event.stopPropagation();
    this.seleccionar.emit(nodo.id);
  }

  // ── Vista previa de la tarjeta ───────────────────────────────────────────

  onEntrarNodo(nodo: NodoOrganigramaVm): void {
    this.nodoPreview.set(nodo);
    this.posicionPreview.set(this.calcularPosicionPreview(nodo));
  }

  onSalirNodo(): void {
    this.nodoPreview.set(null);
    this.posicionPreview.set(null);
  }

  /** Nombre del puesto superior, resuelto sobre el propio grafo. */
  nombreSuperior(nodo: NodoOrganigramaVm): string {
    if (!nodo.padreId) return nodo.esHuerfano ? 'Puesto no visible' : 'Raíz (sin superior)';
    const padre = this.nodos().find((item) => item.id === nodo.padreId);
    return padre ? `${padre.codigo} · ${padre.nombre}` : 'Puesto no visible';
  }

  private calcularPosicionPreview(nodo: NodoOrganigramaVm): { x: number; y: number } | null {
    const viewport = this.viewport()?.nativeElement;
    if (!viewport) return null;

    const zoom = this.zoom();
    const pan = this.pan();
    const centroX = pan.x + nodo.x * zoom;
    const bordeSuperior = pan.y + (nodo.y - nodo.alto / 2) * zoom;
    const bordeInferior = pan.y + (nodo.y + nodo.alto / 2) * zoom;

    const maxX = Math.max(8, viewport.clientWidth - ANCHO_PREVIEW - 8);
    const x = Math.min(Math.max(8, centroX - ANCHO_PREVIEW / 2), maxX);

    let y = bordeInferior + 10;
    if (y + ALTO_PREVIEW_ESTIMADO > viewport.clientHeight - 8) {
      y = bordeSuperior - ALTO_PREVIEW_ESTIMADO - 10;
    }

    return { x, y: Math.max(8, y) };
  }

  pathDe(arista: AristaOrganigramaVm): string {
    return trazarArista(arista);
  }

  colorArista(arista: AristaOrganigramaVm): string {
    return arista.tipo === 'PUNTEADA'
      ? TEMA_HVC.lineasPorTipo['PUNTEADA']?.trazo ?? '#FA9A37'
      : TEMA_HVC.lineasPorTipo['SOLIDA']?.trazo ?? '#1E335E';
  }

  guionArista(arista: AristaOrganigramaVm): string | null {
    return arista.tipo === 'PUNTEADA'
      ? TEMA_HVC.lineasPorTipo['PUNTEADA']?.guion ?? '7 6'
      : null;
  }

  anchoArista(arista: AristaOrganigramaVm): number {
    const base = arista.tipo === 'PUNTEADA' ? 2 : 2;
    return arista.resaltada ? base + 1 : base;
  }

  sombraNodo(nodo: NodoOrganigramaVm): string {
    if (nodo.id === this.seleccionId()) {
      return `0 0 0 2px #ffffff, 0 0 0 4px ${nodo.estilo.acento}, 0 10px 22px -8px rgba(7, 23, 55, 0.45)`;
    }
    if (nodo.coincide) {
      return `0 0 0 3px ${TEMA_HVC.resaltado.trazo}, 0 8px 18px -8px rgba(7, 23, 55, 0.35)`;
    }
    return '0 1px 3px rgba(7, 23, 55, 0.12)';
  }

  etiquetaNodo(nodo: NodoOrganigramaVm): string {
    const partes = [`${nodo.codigo} · ${nodo.nombre}`];
    if (nodo.areaNombre) partes.push(nodo.areaNombre);
    if (nodo.nivelNombre) partes.push(nodo.nivelNombre);
    if (nodo.suplente) partes.push(`Suplente: ${nodo.suplente.nombre}`);
    if (!nodo.activo) partes.push('Inactivo');
    if (nodo.esHuerfano) partes.push('Depende de un puesto no visible');
    return partes.join(' | ');
  }

  // ── Utilidades internas ──────────────────────────────────────────────────

  private puntoArrastre: { x: number; y: number } | null = null;

  private aplicarZoom(valor: number): void {
    this.onSalirNodo();
    const nuevo = this.limitarZoom(valor);
    if (nuevo === this.zoom()) return;
    this.zoom.set(nuevo);
    this.usuarioInteractuo = true;
  }

  private limitarZoom(valor: number): number {
    if (!Number.isFinite(valor)) return 1;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(valor.toFixed(2))));
  }

  private centrarEn(id: string): void {
    const viewport = this.viewport()?.nativeElement;
    const nodo = this.nodos().find((item) => item.id === id);
    if (!viewport || !nodo) return;

    const zoom = this.zoom();
    this.pan.set({
      x: viewport.clientWidth / 2 - nodo.x * zoom,
      y: viewport.clientHeight / 2 - nodo.y * zoom,
    });
    this.usuarioInteractuo = true;
  }
}
