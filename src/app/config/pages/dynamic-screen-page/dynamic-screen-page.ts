import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { ModalAutorizacionComponent } from '../../../auth/components/modal-autorizacion/modal-autorizacion';
import { DynamicScreenComponent } from '../../dynamic-ui/components/dynamic-screen/dynamic-screen';
import { UiEventoAccion } from '../../dynamic-ui/models/dynamic-ui.models';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';

/**
 * Página demo/consumidora del shell dinámico.
 *
 * Ruta: `/dashboard/dinamico/:codigo` (por ejemplo
 * `/dashboard/dinamico/CONFIG_CATALOGOS`).
 *
 * Hospeda el modal de autorización (flujo 428) y resuelve las acciones de
 * cliente que el shell delega (ABRIR_MODAL, NAVEGAR, CAMBIAR_CUERPO).
 */
@Component({
  selector: 'app-dynamic-screen-page',
  standalone: true,
  imports: [DynamicScreenComponent, ModalAutorizacionComponent],
  templateUrl: './dynamic-screen-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DynamicScreenPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);

  autorizacionService = inject(AutorizacionService);
  codigo = signal<string | null>(null);

  ngOnInit(): void {
    this.codigo.set(this.route.snapshot.paramMap.get('codigo'));
  }

  alAccionDelegada(evento: UiEventoAccion): void {
    const { accion, fila } = evento;

    if (accion.tipo === 'NAVEGAR' && accion.endpoint) {
      const destino = accion.endpoint.replace(/^\/+/, '');
      void this.router.navigateByUrl(destino.startsWith('dashboard') ? `/${destino}` : destino);
      return;
    }

    this.toastr.info(
      `La acción "${accion.codigo}" requiere un manejador de cliente` +
        `${accion.manejadorCodigo ? ` (${accion.manejadorCodigo})` : ''}` +
        `${fila ? ` para la fila ${fila['id'] ?? ''}` : ''}.`,
      'Acción de cliente'
    );
  }
}
