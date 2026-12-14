import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiBreadcrumbItem } from '../../models/dynamic-ui.models';

/**
 * Ruta de navegación de una pantalla dinámica.
 *
 * Se dibuja como bloque independiente por encima de la tarjeta del módulo,
 * igual que en los módulos estáticos (`nav` + `ol` separados del encabezado).
 */
@Component({
  selector: 'app-dynamic-breadcrumb',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dynamic-breadcrumb.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicBreadcrumbComponent {
  /** Elementos ordenados raíz → hoja resueltos por el backend. */
  items = input<UiBreadcrumbItem[]>([]);

  /** Los enlaces se resuelven bajo /dashboard porque así vive el layout. */
  enlace(item: UiBreadcrumbItem): string {
    const ruta = (item.pathWeb || '').trim();
    if (!ruta) return '/dashboard';
    return `/dashboard/${ruta.replace(/^\/+/, '')}`;
  }
}
