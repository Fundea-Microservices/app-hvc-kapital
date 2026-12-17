import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { TimezoneDatePipe } from '../../../shared/pipes/timezone-date.pipe';
import { BitacoraService } from '../../../../services/auth/bitacora.service';
import { AuthService } from '../../../../services/auth/auth.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { IBitacoraAutorizacion } from '../../../../interfaces/authorization';
import type { IPagination } from '../../../../interfaces/shared';
import { UiCuerpo } from '../models/dynamic-ui.models';

@Component({
  selector: 'app-dynamic-ui-bitacora-json',
  standalone: true,
  imports: [
    CustomIconComponent,
    PaginationComponent,
    TimezoneDatePipe,
  ],
  templateUrl: './bitacora-json.component.html',
  styleUrl: './bitacora-json.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BitacoraJsonComponent implements OnInit {
  cuerpo = input<UiCuerpo | null>(null);

  private readonly bitacoraService = inject(BitacoraService);
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  readonly autorizacionService = inject(AutorizacionService);

  registros = signal<IBitacoraAutorizacion[]>([]);
  pagination = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });
  buscador = signal('');
  filtroVista = signal<'todos' | 'mis-solicitudes' | 'mis-pendientes'>('todos');
  isLoading = signal(false);

  registroSeleccionado = signal<IBitacoraAutorizacion | null>(null);
  detalleAbierto = signal(false);
  eliminarAbierto = signal(false);
  guardando = signal(false);

  esAdmin = computed(() => this.authService.getUserStorage()?.rol?.esAdmin ?? false);
  userId = computed(() => this.authService.getUserStorage()?.id ?? '');

  ngOnInit(): void {
    void this.fetchData();
  }

  async fetchData(): Promise<void> {
    if (this.isLoading()) return;
    this.isLoading.set(true);

    const { page, pageSize } = this.pagination();
    const userId = this.userId();

    let resp;
    switch (this.filtroVista()) {
      case 'mis-solicitudes':
        resp = await this.bitacoraService.getRegistrosPorSolicitante(userId, { page, limit: pageSize });
        break;
      case 'mis-pendientes':
        resp = await this.bitacoraService.getPendientesPorAutorizador(userId, { page, limit: pageSize });
        break;
      default:
        resp = await this.bitacoraService.getRegistros({
          page,
          limit: pageSize,
          busqueda: this.buscador(),
        });
    }

    if (resp?.success) {
      this.registros.set(resp.data || []);
      if (resp.metadata) {
        this.pagination.update((p) => ({ ...p, totalItems: resp.metadata?.total || 0 }));
      }
    }

    this.isLoading.set(false);
  }

  onSearch(term: string): void {
    this.buscador.set(term);
    this.pagination.update((p) => ({ ...p, page: 1 }));
    void this.fetchData();
  }

  onFiltroChange(filtro: 'todos' | 'mis-solicitudes' | 'mis-pendientes'): void {
    this.filtroVista.set(filtro);
    this.pagination.update((p) => ({ ...p, page: 1 }));
    void this.fetchData();
  }

  onChangePage(nueva: IPagination): void {
    this.pagination.set(nueva);
    void this.fetchData();
  }

  verDetalle(registro: IBitacoraAutorizacion): void {
    this.registroSeleccionado.set(registro);
    this.detalleAbierto.set(true);
  }

  cerrarDetalle(): void {
    this.detalleAbierto.set(false);
    this.registroSeleccionado.set(null);
  }

  abrirEliminar(registro: IBitacoraAutorizacion): void {
    this.registroSeleccionado.set(registro);
    this.eliminarAbierto.set(true);
  }

  cerrarEliminar(): void {
    this.eliminarAbierto.set(false);
    this.registroSeleccionado.set(null);
  }

  async eliminarRegistro(registro: IBitacoraAutorizacion): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    try {
      const resp = await this.bitacoraService.eliminarRegistro(registro.id, { rethrow428: true });
      if (resp?.success) {
        this.cerrarEliminar();
        await this.fetchData();
      }
    } catch (error: any) {
      const manejado = this.autorizacionService.handleError428(error, {
        endpoint: 'auth/bitacora',
        metodoHttp: 'DELETE',
        params: { id: registro.id },
        closeModal: () => this.cerrarEliminar(),
        onSuccess: () => void this.fetchData(),
      });
      if (!manejado) {
        const raw = error?.error?.message;
        this.toastr.error(
          Array.isArray(raw) ? raw.join('\n') : raw || 'No se pudo eliminar el registro.',
          'Error'
        );
      }
    } finally {
      this.guardando.set(false);
    }
  }

  bodyFormateado(registro: IBitacoraAutorizacion): string {
    const crudo = registro.body_request ?? '';
    if (!crudo) return '(sin body)';
    try {
      return JSON.stringify(JSON.parse(crudo), null, 2);
    } catch {
      return crudo;
    }
  }

  getRowNumber(index: number): number {
    const { page, pageSize } = this.pagination();
    return (page - 1) * pageSize + index + 1;
  }
}
