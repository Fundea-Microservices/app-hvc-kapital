import { InjectionToken, Injectable, Inject, Optional, Type } from '@angular/core';
import {
  UiContextoAccionCliente,
  UiContextoModal,
} from '../models/dynamic-ui.models';

/** Entrada del registro: código declarado en `cuerpo.componenteCodigo` → componente. */
export interface DynamicUiComponentEntry {
  codigo: string;
  componente: Type<unknown>;
}

/** Entrada del registro de modales: `manejadorCodigo` → componente de formulario. */
export interface DynamicUiModalEntry {
  codigo: string;
  componente: Type<unknown>;
  /** Título del overlay; si se omite se usa `solicitud.titulo` o el código. */
  titulo?: string | ((contexto: UiContextoModal) => string);
  /** Mapea el contexto de la acción a los inputs del componente (p. ej. `rol: fila`). */
  inputs?: (contexto: UiContextoModal) => Record<string, unknown>;
  /** Clases Tailwind de ancho máximo del overlay (por defecto `sm:max-w-lg`). */
  anchoClase?: string;
}

/** Entrada del registro de manejadores cliente (p. ej. descargar plantilla). */
export interface DynamicUiManejadorEntry {
  codigo: string;
  manejador: (contexto: UiContextoAccionCliente) => void | Promise<void>;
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

/** Registro de modales: `manejadorCodigo` de `ABRIR_MODAL` → componente. */
export const DYNAMIC_UI_MODALES = new InjectionToken<DynamicUiModalEntry[]>(
  'DYNAMIC_UI_MODALES',
  { providedIn: 'root', factory: () => [] }
);

/** Registro de manejadores de acciones de cliente (DESCARGAR, etc.). */
export const DYNAMIC_UI_MANEJADORES = new InjectionToken<DynamicUiManejadorEntry[]>(
  'DYNAMIC_UI_MANEJADORES',
  { providedIn: 'root', factory: () => [] }
);

/**
 * Registro de vistas especiales, modales y manejadores de acciones cliente.
 *
 * - Vistas `ESPECIAL` / `COMPONENTE`: reciben al menos un input `cuerpo`.
 * - Modales: se declaran en `DYNAMIC_UI_MODALES` con el código que usa
 *   `ui.Accion.manejadorCodigo` y, opcionalmente, el mapeo de inputs.
 * - Manejadores: se declaran en `DYNAMIC_UI_MANEJADORES` para acciones de
 *   cliente que no abren un modal (descargas, flujos propios, etc.).
 */
@Injectable({ providedIn: 'root' })
export class DynamicUiRegistry {
  private readonly componentes = new Map<string, Type<unknown>>();
  private readonly modales = new Map<string, DynamicUiModalEntry>();
  private readonly manejadores = new Map<string, DynamicUiManejadorEntry>();

  constructor(
    @Optional() @Inject(DYNAMIC_UI_COMPONENTES) entradas: DynamicUiComponentEntry[] | null,
    @Optional() @Inject(DYNAMIC_UI_MODALES) modales: DynamicUiModalEntry[] | null,
    @Optional() @Inject(DYNAMIC_UI_MANEJADORES) manejadores: DynamicUiManejadorEntry[] | null
  ) {
    for (const entrada of entradas || []) {
      this.registrar(entrada.codigo, entrada.componente);
    }
    for (const entrada of modales || []) {
      this.registrarModal(entrada);
    }
    for (const entrada of manejadores || []) {
      this.registrarManejador(entrada);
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

  // ── Modales ───────────────────────────────────────────────────────────────

  registrarModal(entrada: DynamicUiModalEntry): void {
    const clave = (entrada?.codigo || '').trim().toUpperCase();
    if (!clave || !entrada.componente) return;
    this.modales.set(clave, entrada);
  }

  obtenerModal(codigo: string | null | undefined): DynamicUiModalEntry | null {
    if (!codigo) return null;
    return this.modales.get(codigo.trim().toUpperCase()) ?? null;
  }

  codigosModal(): string[] {
    return Array.from(this.modales.keys());
  }

  // ── Manejadores de acciones cliente ───────────────────────────────────────

  registrarManejador(entrada: DynamicUiManejadorEntry): void {
    const clave = (entrada?.codigo || '').trim().toUpperCase();
    if (!clave || !entrada.manejador) return;
    this.manejadores.set(clave, entrada);
  }

  obtenerManejador(codigo: string | null | undefined): DynamicUiManejadorEntry | null {
    if (!codigo) return null;
    return this.manejadores.get(codigo.trim().toUpperCase()) ?? null;
  }

  codigosManejadores(): string[] {
    return Array.from(this.manejadores.keys());
  }
}
