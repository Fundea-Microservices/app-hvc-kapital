import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { TimezoneDatePipe } from '../../../shared/pipes/timezone-date.pipe';
import { CarouselImagenComponent } from '../../components/carousel-imagen/carousel-imagen';
import { CarouselService } from '../../../../services/config/carousel.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { ICarousel } from '../../../../interfaces/config';
import { IPagination } from '../../../../interfaces/shared';
import { ETIQUETA_VIGENCIA, estadoVigencia, textoAUsuarios } from '../../utils/carousel.utils';
import { UiCuerpo } from '../models/dynamic-ui.models';

type CampoSwitch = 'activo' | 'visibleWeb' | 'visibleApp';
type FiltroEstado = 'todos' | 'activos' | 'inactivos';

@Component({
  selector: 'app-dynamic-ui-carousel-lista',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    CustomIconComponent,
    PaginationComponent,
    TimezoneDatePipe,
    CarouselImagenComponent,
  ],
  templateUrl: './carousel-lista.component.html',
  styleUrl: './carousel-lista.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarouselListaComponent implements OnInit {
  cuerpo = input<UiCuerpo | null>(null);

  private readonly carouselService = inject(CarouselService);
  readonly autorizacionService = inject(AutorizacionService);

  lista = signal<ICarousel[]>([]);
  isLoading = signal(false);
  pagination = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });

  buscador = signal('');
  filtroEstado = signal<FiltroEstado>('todos');
  soloVigentes = signal(false);

  guardandoSwitch = signal<Set<string>>(new Set());

  seleccionado = signal<ICarousel | null>(null);
  mostrarEliminar = signal(false);
  eliminando = signal(false);

  readonly etiquetaVigencia = ETIQUETA_VIGENCIA;

  ngOnInit(): void {
    void this.fetchData();
  }

  async fetchData(): Promise<void> {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    try {
      const estado = this.filtroEstado();
      const resp = await this.carouselService.getCarousels({
        page: this.pagination().page,
        limit: this.pagination().pageSize,
        busqueda: this.buscador().trim(),
        activo: estado === 'todos' ? undefined : estado === 'activos',
        vigente: this.soloVigentes(),
      });
      this.lista.set(resp?.data || []);
      this.pagination.update((p) => ({ ...p, totalItems: resp?.metadata?.total ?? 0 }));
    } finally {
      this.isLoading.set(false);
    }
  }

  buscar(): void {
    this.pagination.update((p) => ({ ...p, page: 1 }));
    void this.fetchData();
  }

  onFiltroEstado(valor: string): void {
    this.filtroEstado.set(valor as FiltroEstado);
    this.buscar();
  }

  onSoloVigentes(valor: boolean): void {
    this.soloVigentes.set(valor);
    this.buscar();
  }

  onChangePage(p: IPagination): void {
    this.pagination.set(p);
    void this.fetchData();
  }

  claveSwitch(item: ICarousel, campo: CampoSwitch): string {
    return `${item.carouselId}-${campo}`;
  }

  async toggle(item: ICarousel, campo: CampoSwitch, valor: boolean): Promise<void> {
    const clave = this.claveSwitch(item, campo);
    if (this.guardandoSwitch().has(clave)) return;

    const original = item;
    this.reemplazar({ ...item, [campo]: valor } as ICarousel);
    this.guardandoSwitch.update((s) => new Set(s).add(clave));

    try {
      const resp = await this.carouselService.updateCarousel(
        item.carouselId,
        { [campo]: valor },
        { silencioso: true, rethrow428: true }
      );
      if (resp?.success) this.reemplazar(resp.data);
      else this.reemplazar(original);
    } catch (error: any) {
      this.reemplazar(original);
      this.manejar428(error, {
        endpoint: 'config/carrusel',
        metodoHttp: 'PUT',
        body: { [campo]: valor },
        params: { id: item.carouselId },
        onSuccess: () => void this.fetchData(),
      });
    } finally {
      this.guardandoSwitch.update((s) => {
        const copia = new Set(s);
        copia.delete(clave);
        return copia;
      });
    }
  }

  private reemplazar(item: ICarousel): void {
    this.lista.update((l) => l.map((c) => (c.carouselId === item.carouselId ? item : c)));
  }

  vigencia(item: ICarousel) {
    return this.etiquetaVigencia[estadoVigencia(item)];
  }

  cantidadUsuarios(item: ICarousel): number {
    return textoAUsuarios(item.usuarios).length;
  }

  tiposTexto(item: ICarousel): string {
    return textoAUsuarios(item.tiposUsuario).join(', ');
  }

  numero(i: number): number {
    const { page, pageSize } = this.pagination();
    return (page - 1) * pageSize + i + 1;
  }

  abrirEliminar(item: ICarousel): void {
    this.seleccionado.set(item);
    this.mostrarEliminar.set(true);
  }

  cerrarEliminar(): void {
    this.mostrarEliminar.set(false);
    this.seleccionado.set(null);
  }

  async eliminar(): Promise<void> {
    const item = this.seleccionado();
    if (!item || this.eliminando()) return;
    this.eliminando.set(true);
    try {
      const resp = await this.carouselService.deleteCarousel(item.carouselId, { rethrow428: true });
      if (resp?.success) {
        this.cerrarEliminar();
        if (this.lista().length === 1 && this.pagination().page > 1) {
          this.pagination.update((p) => ({ ...p, page: p.page - 1 }));
        }
        await this.fetchData();
      }
    } catch (error: any) {
      this.manejar428(error, {
        endpoint: 'config/carrusel',
        metodoHttp: 'DELETE',
        params: { id: item.carouselId },
        onSuccess: () => void this.fetchData(),
      });
    } finally {
      this.eliminando.set(false);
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
      closeModal: () => this.cerrarEliminar(),
    });
  }
}
