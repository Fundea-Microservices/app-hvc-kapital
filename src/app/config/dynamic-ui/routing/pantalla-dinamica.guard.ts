import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { DynamicUiService } from '../services/dynamic-ui.service';

/**
 * Guard `canMatch` para el enrutamiento híbrido del Frontend Dinámico.
 *
 * - Con `environment.uiDinamica.modo === 'estatico'` siempre devuelve `false`
 *   (se usa la ruta estática).
 * - En modo `'hibrido'` o `'dinamico'` resuelve la pantalla por código; si
 *   existe, está activa y es visible para el usuario devuelve `true` y la ruta
 *   dinámica se activa. Si no, devuelve `false`.
 * - En modo `'dinamico'` las rutas estáticas de respaldo no se registran
 *   (`app.routes.ts`), por lo que una pantalla ausente termina en 404; en
 *   `'hibrido'`/`'estatico'` sí existen como fallback y para rollback.
 */
export function pantallaDinamicaDisponible(codigo: string): CanMatchFn {
  return () => {
    const modo = environment.uiDinamica?.modo ?? 'estatico';
    if (modo === 'estatico') return false;
    return inject(DynamicUiService).pantallaDisponible(codigo);
  };
}
