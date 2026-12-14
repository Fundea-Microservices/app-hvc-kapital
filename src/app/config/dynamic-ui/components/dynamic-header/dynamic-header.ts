import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CustomIconComponent } from '../../../../shared/components/custom-icon/custom-icon.component';
import { UiAccion, UiBoton, UiPantalla } from '../../models/dynamic-ui.models';

/**
 * Cabecera de una pantalla dinámica: ícono, título y botones de ámbito CABECERA.
 *
 * El breadcrumb vive en `app-dynamic-breadcrumb`, como bloque aparte por encima
 * de la tarjeta del módulo.
 *
 * No ejecuta acciones: emite `accion` para que el shell decida (modal,
 * navegación o endpoint).
 */
@Component({
  selector: 'app-dynamic-header',
  standalone: true,
  imports: [CustomIconComponent],
  templateUrl: './dynamic-header.html',
  styleUrl: './dynamic-header.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicHeaderComponent {
  pantalla = input<UiPantalla | null>(null);
  botones = input<UiBoton[]>([]);
  acciones = input<UiAccion[]>([]);

  accion = output<UiBoton>();

  readonly titulo = computed(
    () => this.pantalla()?.tituloOverride || 'Sin título'
  );

  readonly icono = computed(
    () => this.pantalla()?.iconoOverride || 'layout-dashboard'
  );

  clasesBoton(boton: UiBoton): string {
    const base =
      'inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
    switch (boton.variante) {
      case 'SECONDARY':
        return `${base} border border-primary-light bg-white text-primary-dark hover:bg-hover`;
      case 'ACCENT':
        return `${base} bg-accent-orange text-primary-dark hover:opacity-90`;
      case 'GOLD':
        return `${base} bg-accent-gold text-primary-dark hover:opacity-90`;
      case 'DANGER':
        return `${base} bg-danger text-white hover:opacity-90`;
      case 'GHOST':
        return `${base} bg-transparent text-primary hover:bg-hover`;
      default:
        return `${base} btn-hvc-primary`;
    }
  }

  emitir(boton: UiBoton): void {
    this.accion.emit(boton);
  }
}
