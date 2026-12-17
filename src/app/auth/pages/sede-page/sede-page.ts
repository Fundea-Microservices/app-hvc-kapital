import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import { SedeService } from '../../../../services/auth/sede.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { ISede } from '../../../../interfaces/auth';
import { IPagination } from '../../../../interfaces/shared';
import { UpsertSedeComponent } from '../../components/upsert-sede/upsert-sede';
import { ModalAutorizacionComponent } from '../../components/modal-autorizacion/modal-autorizacion';

const emptySede: ISede = {
  nombre: '',
  municipioLegado: '',
  departamentoLegado: '',
  telefono: '',
  direccion: '',
};

@Component({
  selector: 'app-sede-page',
  standalone: true,
  imports: [RouterLink, CustomIconComponent, PaginationComponent, UpsertSedeComponent, ModalAutorizacionComponent],
  templateUrl: './sede-page.html',
  styleUrl: './sede-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class SedePageComponent {
  private sedeService = inject(SedeService);
  autorizacionService = inject(AutorizacionService);

  sedesList = signal<ISede[]>([]);
  pagination = signal<IPagination>({ page: 1, pageSize: 10, totalItems: 0 });
  isLoading = signal(false);
  buscador = signal('');

  nuevaSede = signal(true);
  sedeEdit = signal<ISede>({ ...emptySede });
  modal = signal({ titulo: 'Crear Sede' });
  guardando = signal(false);

  @ViewChild('upsertModal', { static: true }) upsertModal!: ElementRef<HTMLDivElement>;
  @ViewChild('deleteModal', { static: true }) deleteModal!: ElementRef<HTMLDivElement>;

  async ngOnInit() {
    this.fetchData();
  }

  ngAfterViewInit() {
    if (typeof window !== 'undefined' && (window as any).HSStaticMethods) {
      setTimeout(() => (window as any).HSStaticMethods.autoInit(), 100);
    }
  }

  async fetchData() {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    const resp = await this.sedeService.getSedes({
      page: this.pagination().page,
      limit: this.pagination().pageSize,
      busqueda: this.buscador(),
    });
    if (resp?.success) {
      this.sedesList.set(resp.data || []);
      if (resp.metadata) {
        this.pagination.update(p => ({ ...p, totalItems: resp.metadata?.total || 0 }));
      }
    }
    this.isLoading.set(false);
  }

  onSearch(term: string) {
    this.buscador.set(term);
    this.pagination.update(p => ({ ...p, page: 1 }));
    this.fetchData();
  }

  onChangePage(newPagination: IPagination) {
    this.pagination.set(newPagination);
    this.fetchData();
  }

  openUpsertModal(nuevo: boolean, sede: ISede = emptySede) {
    this.nuevaSede.set(nuevo);
    this.sedeEdit.set({ ...sede });
    this.modal.update(m => ({ ...m, titulo: nuevo ? 'Nueva sede' : 'Editar sede' }));
    const modalEl = this.upsertModal.nativeElement;
    if ((window as any).HSOverlay) new (window as any).HSOverlay(modalEl).open();
  }

  openDeleteModal(sede: ISede) {
    this.sedeEdit.set({ ...sede });
    const modalEl = this.deleteModal.nativeElement;
    if ((window as any).HSOverlay) new (window as any).HSOverlay(modalEl).open();
  }

  closeModal() {
    if ((window as any).HSOverlay) {
      (window as any).HSOverlay.close(this.upsertModal.nativeElement);
      (window as any).HSOverlay.close(this.deleteModal.nativeElement);
    }
  }

  async upsertSede(sede: ISede) {
    this.guardando.set(true);
    try {
      if (this.nuevaSede()) {
        try {
          const resp = await this.sedeService.createSede(sede);
          if (resp?.success) { this.fetchData(); this.closeModal(); }
        } catch (error: any) {if (error.status === 428) {
             this.closeModal();
             const d = error.error?.requiresAuth ? error.error : { requiresAuth: true, permisoId: error.error?.permisoId || '', permisoCodigo: error.error?.permisoCodigo || '' };
             this.autorizacionService.ejecutarConCallbacks(
               { endpoint: 'auth/sedes', metodoHttp: 'POST', body: this.sedeService.payload(sede) },
               { onSuccess: () => this.fetchData() },
               d
             );
           }
        }
      } else {
        try {
          const resp = await this.sedeService.updateSede(sede.id!, sede);
          if (resp?.success) { this.fetchData(); this.closeModal(); }
        } catch (error: any) {if (error.status === 428) {
             this.closeModal();
             const d = error.error?.requiresAuth ? error.error : { requiresAuth: true, permisoId: error.error?.permisoId || '', permisoCodigo: error.error?.permisoCodigo || '' };
             this.autorizacionService.ejecutarConCallbacks(
               { endpoint: 'auth/sedes', metodoHttp: 'PUT', body: this.sedeService.payload(sede), params: { id: sede.id! } },
               { onSuccess: () => this.fetchData() },
               d
             );
           }
        }
      }
    } finally {
      this.guardando.set(false);
    }
  }

  async deleteSede(sede: ISede) {
    try {
      const resp = await this.sedeService.deleteSede(sede.id!);
      if (resp?.success) { this.fetchData(); this.closeModal(); }
    } catch (error: any) {if (error.status === 428) {
         this.closeModal();
         const d = error.error?.requiresAuth ? error.error : { requiresAuth: true, permisoId: error.error?.permisoId || '', permisoCodigo: error.error?.permisoCodigo || '' };
         this.autorizacionService.ejecutarConCallbacks(
           { endpoint: 'auth/sedes', metodoHttp: 'DELETE', params: { id: sede.id! } },
           { onSuccess: () => { this.fetchData(); this.closeModal(); } },
           d
         );
       }
    }
  }
}
