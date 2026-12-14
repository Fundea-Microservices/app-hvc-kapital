import { InjectionToken, Injectable, Inject, Type } from '@angular/core';

/** Entrada del registro: código declarado en `cuerpo.componenteCodigo` → componente. */
export interface DynamicUiComponentEntry {
  codigo: string;
  componente: Type<unknown>;
}

/**
 * Proveedor del registro. Se puede extender desde el bootstrap o desde los
 * `providers` de una ruta:
 *
 * ```ts
 * { provide: DYNAMIC_UI_COMPONENTES, useValue: [{ codigo: 'MAPA', componente: MapaComponent }] }
 * ```
 */
export const DYNAMIC_UI_COMPONENTES = new InjectionToken<DynamicUiComponentEntry[]>(
  'DYNAMIC_UI_COMPONENTES',
  { providedIn: 'root', factory: () => [] }
);

/**
 * Registro de vistas especiales (`ESPECIAL` / `COMPONENTE`).
 *
 * El contrato mínimo del componente registrado es declarar un input `cuerpo`
 * de tipo `UiCuerpo` si necesita leer `paramsFijosJson`, `columnas`, etc.
 */
@Injectable({ providedIn: 'root' })
export class DynamicUiRegistry {
  private readonly componentes = new Map<string, Type<unknown>>();

  constructor(
    @Inject(DYNAMIC_UI_COMPONENTES) entradas: DynamicUiComponentEntry[]
  ) {
    for (const entrada of entradas || []) {
      this.registrar(entrada.codigo, entrada.componente);
    }
  }

  registrar(codigo: string, componente: Type<unknown>): void {
    const clave = (codigo || '').trim().toUpperCase();
    if (!clave) return;
    this.componentes.set(clave, componente);
  }

  obtener(codigo: string | null | undefined): Type<unknown> | null {
    if (!codigo) return null;
    return this.componentes.get(codigo.trim().toUpperCase()) ?? null;
  }

  /** Códigos registrados; útil para diagnóstico. */
  codigos(): string[] {
    return Array.from(this.componentes.keys());
  }
}
