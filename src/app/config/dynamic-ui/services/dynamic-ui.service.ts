import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { HttpService } from '../../../../services/HttpService';
import { ApiResponse } from '../../../../interfaces/api-response';
import {
  UiAccion,
  UiApiResponse,
  UiConfigResuelta,
  UiCuerpo,
  UiFila,
  UiFiltro,
  UiOpcionFiltro,
} from '../models/dynamic-ui.models';

interface EntradaCache {
  etag: string | null;
  config: UiConfigResuelta;
}

/**
 * Consumo de la configuración UI (`/v1/ui`) y de los datos declarados por la
 * propia configuración (cuerpos TABLA, filtros y acciones).
 *
 * Resolución de pantalla:
 *  - Guarda el último `ETag` (`"ui-<version>"`) por clave y lo reenvía en
 *    `If-None-Match`.
 *  - Un `304 Not Modified` llega como error HTTP en Angular (`status === 304`);
 *    se traduce a la configuración cacheada sin volver a pintar la pantalla.
 *
 * El payload ya viene filtrado por permisos desde el backend: aquí no se
 * re-filtran botones, filtros, cuerpos ni columnas.
 */
@Injectable({ providedIn: 'root' })
export class DynamicUiService extends HttpService {
  private readonly toastr = inject(ToastrService);
  private readonly cache = new Map<string, EntradaCache>();

  constructor() {
    super(inject(HttpClient));
  }

  // ── Runtime de configuración ──────────────────────────────────────────────

  /** `GET /ui/pantallas/por-codigo/:codigo`. */
  resolverPorCodigo(codigo: string): Promise<UiConfigResuelta | null> {
    const limpio = (codigo || '').trim().toUpperCase();
    if (!limpio) return Promise.resolve(null);

    return this.resolverConfig(
      `codigo:${limpio}`,
      `/ui/pantallas/por-codigo/${encodeURIComponent(limpio)}`
    );
  }

  /** `GET /ui/pantallas/por-menu/:menuId`. */
  resolverPorMenu(menuId: string): Promise<UiConfigResuelta | null> {
    const limpio = (menuId || '').trim();
    if (!limpio) return Promise.resolve(null);

    return this.resolverConfig(
      `menu:${limpio}`,
      `/ui/pantallas/por-menu/${encodeURIComponent(limpio)}`
    );
  }

  /** Descarta la caché local (tras una mutación administrativa, por ejemplo). */
  invalidarCache(clave?: string): void {
    if (clave) {
      this.cache.delete(clave);
      return;
    }
    this.cache.clear();
  }

  private async resolverConfig(
    clave: string,
    url: string
  ): Promise<UiConfigResuelta | null> {
    const cache = this.cache.get(clave);
    const headers: { [key: string]: string } = cache?.etag
      ? { 'If-None-Match': cache.etag }
      : {};

    try {
      const resp = await firstValueFrom(
        this.get<UiApiResponse<UiConfigResuelta>>(url, undefined, headers)
      );

      const config = resp.body?.data;
      if (!resp.body?.success || !config) {
        this.toastr.error(
          resp.body?.message || 'La configuración de la pantalla llegó vacía.',
          'Error'
        );
        return null;
      }

      this.cache.set(clave, {
        etag: resp.headers.get('ETag'),
        config,
      });

      return config;
    } catch (error: any) {
      // Sin cambios: se reutiliza la configuración cacheada.
      if (error?.status === 304 && cache) return cache.config;

      this.mostrarError(error, 'No se pudo resolver la configuración de la pantalla');
      return null;
    }
  }

  // ── Datos de cuerpos TABLA ────────────────────────────────────────────────

  /**
   * Consulta `cuerpo.endpointDatos` combinando parámetros fijos, filtros y
   * paginación. Devuelve las filas y el total leído de `cuerpo.campoTotal`.
   */
  async consultarFilas(
    cuerpo: UiCuerpo,
    filtros: Record<string, unknown>,
    pagina: number,
    limite: number
  ): Promise<{ filas: UiFila[]; total: number } | null> {
    if (!cuerpo.endpointDatos) {
      this.toastr.error(
        `El cuerpo "${cuerpo.codigo}" no declara endpointDatos.`,
        'Configuración inválida'
      );
      return null;
    }

    const params: Record<string, unknown> = {
      ...this.parseJsonObjeto(cuerpo.paramsFijosJson),
      ...this.limpiarParametros(filtros),
    };

    if (cuerpo.paginado) {
      params['page'] = pagina;
      params['limit'] = limite;
    }

    try {
      const resp = await firstValueFrom(
        this.get<ApiResponse<unknown>>(
          this.normalizarUrl(cuerpo.endpointDatos),
          params
        )
      );

      if (!resp.body?.success) {
        this.toastr.error(
          resp.body?.message || 'No se pudieron obtener los datos.',
          'Error'
        );
        return null;
      }

      // El backend no admite un parámetro de orden en los endpoints de datos
      // (whitelist estricta de query params): se ordena en cliente.
      const filas = this.ordenarFilas(
        this.normalizarFilas(resp.body.data),
        cuerpo.ordenPorDefecto
      );

      const total = Number(
        this.leerCampo(
          resp.body,
          cuerpo.campoTotal || 'metadata.total',
          filas.length
        )
      );

      return { filas, total: Number.isFinite(total) ? total : filas.length };
    } catch (error: any) {
      this.mostrarError(error, 'No se pudieron obtener los datos de la tabla');
      return null;
    }
  }

  /**
   * Lee una muestra (una fila) de un endpoint declarado por un cuerpo TABLA.
   *
   * La usa el constructor para autodescubrir columnas. Solo consulta `GET`:
   * un endpoint de escritura no debe ejecutarse desde el asistente.
   */
  async muestrearEndpoint(endpoint: string, metodo = 'GET'): Promise<UiFila[]> {
    const ruta = this.normalizarUrl(endpoint);
    if (!ruta || ruta === '/') return [];

    if ((metodo || 'GET').toUpperCase() !== 'GET') {
      this.toastr.warning(
        'La detección de columnas solo consulta endpoints GET.',
        'Detección no disponible'
      );
      return [];
    }

    try {
      const resp = await firstValueFrom(
        this.get<ApiResponse<unknown>>(ruta, { page: 1, limit: 1 })
      );

      if (!resp.body?.success) {
        this.toastr.error(
          resp.body?.message || 'El endpoint no devolvió datos.',
          'Error'
        );
        return [];
      }

      return this.normalizarFilas(resp.body.data);
    } catch (error: any) {
      this.mostrarError(error, 'No se pudo consultar el endpoint para detectar columnas');
      return [];
    }
  }

  // ── Opciones de filtros ───────────────────────────────────────────────────

  /**
   * Carga las opciones de un filtro.
   *
   * - `ENDPOINT` / `DEPENDIENTE`: usa `fuenteRef` como ruta.
   * - `CATALOGO`: `fuenteRef` es el código del catálogo →
   *   `/catalogos/codigo/:codigo/opciones`.
   * - `MODULO` / `FUNCIONALIDAD`: rutas conocidas de configuración.
   *
   * Cuando el filtro depende de otro, el valor del padre se envía con la
   * `campoQuery` del filtro padre.
   */
  async cargarOpciones(
    filtro: UiFiltro,
    filtros: UiFiltro[],
    valores: Record<string, unknown>
  ): Promise<UiOpcionFiltro[]> {
    const ruta = this.rutaOpciones(filtro);
    if (!ruta) return [];

    const params: Record<string, unknown> = { todos: true };

    const padre = filtros.find((f) => f.id === filtro.dependerDeFiltroId);
    const valorPadre = padre ? valores[padre.codigo] : undefined;
    if (padre && valorPadre !== undefined && valorPadre !== '') {
      params[padre.campoQuery] = valorPadre;
    }

    try {
      const resp = await firstValueFrom(
        this.get<ApiResponse<unknown>>(ruta, params)
      );

      if (!resp.body?.success) return [];

      const datos = resp.body.data;
      const lista = Array.isArray((datos as { opciones?: unknown })?.opciones)
        ? ((datos as { opciones: unknown[] }).opciones as unknown[])
        : this.normalizarFilas(datos);

      const campoValor = filtro.fuenteValorCampo || 'id';
      const campoTexto = filtro.fuenteTextoCampo || 'nombre';

      return lista
        .map((item) => {
          const registro = (item ?? {}) as Record<string, unknown>;
          return {
            valor: String(this.leerCampo(registro, campoValor, '')),
            texto: String(
              this.leerCampo(registro, campoTexto, '') ||
                this.leerCampo(registro, campoValor, '')
            ),
          };
        })
        .filter((opcion) => opcion.valor !== '');
    } catch (error: any) {
      // Un filtro sin opciones no debe romper la pantalla.
      console.warn('🚀 ~ DynamicUiService ~ cargarOpciones:', error?.status);
      return [];
    }
  }

  private rutaOpciones(filtro: UiFiltro): string | null {
    if (filtro.fuenteRef) {
      if (filtro.fuenteTipo === 'CATALOGO') {
        return `/catalogos/codigo/${encodeURIComponent(filtro.fuenteRef)}/opciones`;
      }
      return this.normalizarUrl(filtro.fuenteRef);
    }

    switch (filtro.fuenteTipo) {
      case 'MODULO':
        return '/modulos';
      case 'FUNCIONALIDAD':
        return '/config/funcionalidades';
      default:
        return null;
    }
  }

  // ── Acciones ──────────────────────────────────────────────────────────────

  /**
   * Ejecuta una acción con endpoint declarado (ALTERNAR_ESTADO,
   * EJECUTAR_ENDPOINT, CONFIRMAR_ELIMINACION, etc.). Los errores se propagan
   * para que el llamador resuelva el flujo 428.
   */
  async ejecutarAccion(
    accion: UiAccion,
    fila?: UiFila,
    bodyOverride?: unknown,
    campoIdFila?: string | null
  ): Promise<unknown> {
    const ruta = this.rutaAccion(accion, fila, campoIdFila);
    if (!ruta) {
      throw new Error(
        `La acción "${accion.codigo}" no declara endpoint ejecutable.`
      );
    }

    const metodo = (accion.metodoHttp || 'POST').toUpperCase();
    const body = bodyOverride ?? this.parseJson(accion.parametrosJson);

    const peticion =
      metodo === 'GET'
        ? this.get<ApiResponse<unknown>>(ruta, body as Record<string, unknown>)
        : metodo === 'DELETE'
          ? this.delete<ApiResponse<unknown>>(ruta, body)
          : metodo === 'PATCH'
            ? this.patch<ApiResponse<unknown>>(ruta, body)
            : metodo === 'PUT'
              ? this.put<ApiResponse<unknown>>(ruta, body)
              : this.post<ApiResponse<unknown>>(ruta, body);

    const resp = await firstValueFrom(peticion);
    return resp.body;
  }

  /**
   * Ruta relativa para el flujo 428. Se descarta el segmento `:id` porque el
   * ejecutor reconstruye la ruta a partir de `params: { id }`.
   */
  rutaRelativaAccion(accion: UiAccion): string {
    if (!accion.endpoint) return '';

    return this.normalizarUrl(accion.endpoint)
      .split('?')[0]
      .replace(/\/:id\b/g, '')
      .replace(/^\//, '');
  }

  private rutaAccion(
    accion: UiAccion,
    fila?: UiFila,
    campoIdFila?: string | null
  ): string | null {
    if (!accion.endpoint) return null;

    let ruta = this.normalizarUrl(accion.endpoint);
    if (ruta.includes(':id')) {
      const campo = (campoIdFila || '').trim() || 'id';
      const id = fila ? String(this.leerCampo(fila, campo, '')) : '';
      ruta = ruta.replace(':id', encodeURIComponent(id));
    }
    return ruta;
  }

  // ── Utilidades ────────────────────────────────────────────────────────────

  /** Convierte una ruta absoluta o con `/v1` al formato relativo de HttpService. */
  private normalizarUrl(url: string): string {
    let ruta = (url || '').trim();
    const marca = ruta.indexOf('/v1/');
    if (marca >= 0) {
      ruta = ruta.slice(marca + 3);
    } else if (/^https?:\/\//i.test(ruta)) {
      try {
        ruta = new URL(ruta).pathname;
      } catch {
        // se deja la ruta original
      }
    }

    return ruta.startsWith('/') ? ruta : `/${ruta}`;
  }

  /**
   * Ordena las filas en cliente según `cuerpo.ordenPorDefecto` (`campo:asc|desc`).
   *
   * No se envía como query param porque los endpoints de datos validan sus
   * parámetros con whitelist y rechazarían cualquier propiedad extra.
   */
  private ordenarFilas(filas: UiFila[], ordenPorDefecto: string | null): UiFila[] {
    const texto = (ordenPorDefecto || '').trim();
    if (!texto) return filas;

    const [campo, direccion] = texto.split(':');
    if (!campo) return filas;

    const factor = (direccion || 'asc').toLowerCase() === 'desc' ? -1 : 1;

    return [...filas].sort((a, b) => {
      const va = this.leerCampo(a, campo, null);
      const vb = this.leerCampo(b, campo, null);

      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;

      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;

      return (
        String(va).localeCompare(String(vb), 'es', { numeric: true, sensitivity: 'base' }) *
        factor
      );
    });
  }

  /**
   * Normaliza `data` a un arreglo de filas.
   *
   * El contrato devuelve `data` como arreglo; se toleran además los envoltorios
   * `data.data`, `data.rows` y `data.items` para no romper la tabla.
   */
  private normalizarFilas(datos: unknown): UiFila[] {
    if (Array.isArray(datos)) return datos as UiFila[];

    if (datos && typeof datos === 'object') {
      for (const clave of ['data', 'rows', 'items']) {
        const anidado = (datos as Record<string, unknown>)[clave];
        if (Array.isArray(anidado)) return anidado as UiFila[];
      }
    }

    return [];
  }

  /** Lee una ruta `a.b.c` en un objeto. */
  private leerCampo(objeto: unknown, ruta: string, porDefecto: unknown): unknown {
    if (!objeto || !ruta) return porDefecto;

    let actual: unknown = objeto;
    for (const parte of ruta.split('.')) {
      if (actual === null || actual === undefined) return porDefecto;
      actual = (actual as Record<string, unknown>)[parte];
    }

    return actual ?? porDefecto;
  }

  private parseJson(texto: string | null): unknown {
    if (!texto) return undefined;
    try {
      return JSON.parse(texto);
    } catch {
      return undefined;
    }
  }

  private parseJsonObjeto(texto: string | null): Record<string, unknown> {
    const valor = this.parseJson(texto);
    return valor && typeof valor === 'object' && !Array.isArray(valor)
      ? (valor as Record<string, unknown>)
      : {};
  }

  private limpiarParametros(
    valores: Record<string, unknown>
  ): Record<string, unknown> {
    const limpios: Record<string, unknown> = {};
    for (const [clave, valor] of Object.entries(valores)) {
      if (valor === undefined || valor === null || valor === '') continue;
      if (Array.isArray(valor)) {
        if (valor.length > 0) limpios[clave] = valor.join(',');
        continue;
      }
      limpios[clave] = valor;
    }
    return limpios;
  }

  private mostrarError(error: any, fallback: string): void {
    console.log('🚀 ~ DynamicUiService ~ error:', error);
    const raw = error?.error?.message;
    const mensaje = Array.isArray(raw) ? raw.join('\n') : raw || fallback;
    this.toastr.error(mensaje, 'Error');
  }
}
