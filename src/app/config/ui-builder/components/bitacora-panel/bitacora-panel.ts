import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import {
  etiquetaAccionBitacora,
  UiBitacoraRegistro,
} from '../../models/ui-builder.models';

/** Bitácora de solo lectura de los cambios de configuración UI. */
@Component({
  selector: 'app-bitacora-panel',
  standalone: true,
  templateUrl: './bitacora-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BitacoraPanelComponent {
  registros = input<UiBitacoraRegistro[]>([]);
  ocupado = input(false);

  buscar = output<string>();

  readonly etiqueta = etiquetaAccionBitacora;

  alBuscar(valor: string): void {
    this.buscar.emit(valor);
  }

  fecha(valor: string): string {
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime())
      ? valor
      : new Intl.DateTimeFormat('es-HN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(fecha);
  }
}
