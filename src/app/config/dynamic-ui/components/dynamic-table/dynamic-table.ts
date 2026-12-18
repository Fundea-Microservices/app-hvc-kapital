import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CustomIconComponent } from '../../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination';
import { IPagination } from '../../../../../interfaces/shared';
import {
  UiBoton,
  UiColumna,
  UiCuerpo,
  UiFila,
} from '../../models/dynamic-ui.models';
import { DynamicUiService } from '../../services/dynamic-ui.service';

const REFERENCIA_CATALOGO_REGEX =
  /^([A-Z][A-Z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*(?:\+[A-Za-z_][A-Za-z0-9_]*)?)$/;

/**
 * Cuerpo TABLA: pinta las columnas configuradas (`origen`, `tipoDato`,
 * `alineacion`, `anchoPx`) y las acciones de fila (`ambito = FILA`).
 *
 * No consulta datos ni ejecuta acciones: recibe filas desde el shell y emite
 * `accionFila`, `alternar` y `paginaChange`.
 */
@Component({
  selector: 'app-dynamic-table',
  standalone: true,
  imports: [CustomIconComponent, PaginationComponent],
  templateUrl: './dynamic-table.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicTableComponent {
  private readonly uiService = inject(DynamicUiService);

  cuerpo = input.required<UiCuerpo>();
  filas = input<UiFila[]>([]);
  total = input<number>(0);
  pagina = input<number>(1);
  limite = input<number>(10);
  cargando = input<boolean>(false);
  botonesFila = input<UiBoton[]>([]);

  accionFila = output<{ boton: UiBoton; fila: UiFila; cuerpo: UiCuerpo }>();
  alternar = output<{
    columna: UiColumna;
    fila: UiFila;
    activo: boolean;
    cuerpo: UiCuerpo;
  }>();
  paginaChange = output<number>();

  readonly columnas = computed<UiColumna[]>(() =>
    [...(this.cuerpo().columnas ?? [])].sort((a, b) => a.orden - b.orden)
  );

  readonly paginacion = computed<IPagination>(() => ({
    page: this.pagina(),
    pageSize: this.limite(),
    totalItems: this.total(),
  }));

  readonly hayAcciones = computed(() => this.botonesFila().length > 0);

  /** Si la configuración ya declara columna INDICE, no se pinta el `#` extra. */
  readonly tieneColumnaIndice = computed(() =>
    this.columnas().some((columna) => columna.origen === 'INDICE')
  );

  /** Si la configuración ya declara columna ACCIONES, no se pinta la extra. */
  readonly tieneColumnaAcciones = computed(() =>
    this.columnas().some((columna) => columna.origen === 'ACCIONES')
  );

  readonly totalColumnas = computed(
    () =>
      this.columnas().length +
      (this.hayAcciones() && !this.tieneColumnaAcciones() ? 1 : 0) +
      (this.tieneColumnaIndice() ? 0 : 1)
  );

  /** Se incrementa cuando termina la carga de un catálogo de lookup. */
  readonly lookupVersion = signal(0);
  private readonly avisosLookup = new Set<string>();

  constructor() {
    effect(() => {
      const columnas = this.columnas();
      const filas = this.filas();
      const catalogos = new Set<string>();

      for (const columna of columnas) {
        if (columna.origen === 'LOOKUP') {
          const ref = this.catalogoDeRef(columna.lookupRef);
          if (ref) catalogos.add(ref.catalogo);
        }
        if (this.formateadorEsRol(columna.formateadorCodigo)) {
          catalogos.add('ROLES');
        }
      }

      if (catalogos.size === 0) return;

      untracked(async () => {
        await Promise.all(
          [...catalogos].map((catalogo) => this.uiService.precargarLookup(catalogo))
        );
        // Fuerza a reevaluar las celdas que dependen de un lookup async.
        void filas;
        this.lookupVersion.update((version) => version + 1);
      });
    });
  }

  /** Número de fila absoluto (índice + offset de página). */
  indiceFila(indice: number): number {
    return (this.pagina() - 1) * this.limite() + indice + 1;
  }

  valor(fila: UiFila, columna: UiColumna): unknown {
    if (!columna.campoCodigo) return null;

    let actual: unknown = fila;
    for (const parte of columna.campoCodigo.split('.')) {
      if (actual === null || actual === undefined) return null;
      actual = (actual as Record<string, unknown>)[parte];
    }
    return actual ?? null;
  }

  /** Nombre del ícono Lucide para columnas `ICONO` (null si no hay valor). */
  iconoDe(fila: UiFila, columna: UiColumna): string | null {
    const valor = this.valor(fila, columna);
    if (valor === null || valor === undefined) return null;
    const texto = String(valor).trim();
    return texto || null;
  }

  /** Texto mostrado según `tipoDato` (BOOLEAN_SWITCH se dibuja aparte). */
  textoCelda(fila: UiFila, columna: UiColumna): string {
    const formateado = this.aplicarFormateador(
      columna.formateadorCodigo,
      this.valor(fila, columna)
    );
    if (formateado !== null) return formateado;

    if (columna.origen === 'LOOKUP') return this.textoLookupCelda(fila, columna);

    const valor = this.valor(fila, columna);
    if (valor === null || valor === undefined) return '—';

    switch (columna.tipoDato) {
      case 'MONEDA': {
        const numero = Number(valor);
        return Number.isFinite(numero)
          ? new Intl.NumberFormat('es-HN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(numero)
          : String(valor);
      }
      case 'NUMERO': {
        const numero = Number(valor);
        return Number.isFinite(numero)
          ? new Intl.NumberFormat('es-HN').format(numero)
          : String(valor);
      }
      case 'FECHA': {
        const fecha = new Date(String(valor));
        return Number.isNaN(fecha.getTime())
          ? String(valor)
          : new Intl.DateTimeFormat('es-HN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }).format(fecha);
      }
      case 'BOOLEAN_SWITCH':
        return valor ? 'Activo' : 'Inactivo';
      default:
        if (typeof valor === 'object') {
          return JSON.stringify(valor);
        }
        return String(valor);
    }
  }

  /**
   * Resuelve una celda LOOKUP:
   *  1. Si `lookupRef` es una ruta presente en la fila (`funcionalidad.nombre`),
   *     la lee directamente sin peticiones.
   *  2. Si es `CATALOGO.campo[+campo]`, usa el catálogo cacheado.
   *  3. Si no se puede resolver, muestra el valor crudo y avisa una sola vez.
   */
  private textoLookupCelda(fila: UiFila, columna: UiColumna): string {
    // Dependencia reactiva: se reevalúa al terminar la carga de un catálogo.
    this.lookupVersion();

    const crudo = this.valor(fila, columna);
    const ref = (columna.lookupRef || '').trim();

    if (ref) {
      const textoFila = this.leerRefEnFila(fila, ref);
      if (textoFila !== null) return textoFila;

      const destino = this.catalogoDeRef(ref);
      if (destino) {
        const textoCatalogo = this.uiService.textoLookup(
          destino.catalogo,
          destino.campos,
          crudo
        );
        if (textoCatalogo !== null) return textoCatalogo;
        this.advertirLookupSinResolver(columna, ref);
      }
    }

    return this.textoCrudoLookup(crudo);
  }

  /**
   * Formateadores declarativos soportados por `columna.formateadorCodigo`.
   * Devuelve `null` si no hay formateador aplicable (se usa el `tipoDato`).
   */
  private aplicarFormateador(
    formateadorCodigo: string | null,
    valor: unknown
  ): string | null {
    const crudo = (formateadorCodigo || '').trim();
    const codigo = crudo.toUpperCase();
    if (!codigo) return null;

    // Reglas de fila (no de formato): `BLOQUEAR_SI:<ruta>` deshabilita el
    // switch de la columna cuando el campo de la fila es verdadero.
    if (codigo.startsWith('BLOQUEAR_SI:')) return null;

    if (codigo.startsWith('SI_VERDADERO:')) {
      const texto = crudo.slice('SI_VERDADERO:'.length).trim();
      const activo = valor === true || String(valor).toLowerCase() === 'true';
      return activo ? texto || 'Sí' : '—';
    }

    switch (codigo) {
      case 'MAYUSCULAS':
      case 'UPPER':
        return valor === null || valor === undefined ? '—' : String(valor).toUpperCase();
      case 'ROL_POR_ID':
      case 'ROL_NOMBRE': {
        this.lookupVersion();
        if (valor === null || valor === undefined || valor === '') return '—';
        return this.uiService.textoLookup('ROLES', 'nombre', valor) ?? this.textoCrudoLookup(valor);
      }
      default:
        return null;
    }
  }

  /** `true` si `columna.formateadorCodigo` declara `BLOQUEAR_SI:<ruta>` verdadero. */
  switchBloqueado(fila: UiFila, columna: UiColumna): boolean {
    const crudo = (columna.formateadorCodigo || '').trim();
    if (!crudo.toUpperCase().startsWith('BLOQUEAR_SI:')) return false;
    const ruta = crudo.slice('BLOQUEAR_SI:'.length).trim();
    if (!ruta) return false;
    const valor = this.valorRuta(fila, ruta);
    return valor === true || String(valor).toLowerCase() === 'true';
  }

  private formateadorEsRol(formateadorCodigo: string | null): boolean {
    const codigo = (formateadorCodigo || '').trim().toUpperCase();
    return codigo === 'ROL_POR_ID' || codigo === 'ROL_NOMBRE';
  }

  /** Reglas de visibilidad por fila declaradas en `UiBoton.visibleSi*`. */
  esBotonVisible(boton: UiBoton, fila: UiFila): boolean {
    if (!boton.visibleSiCampo) return true;

    const valor = this.valorRuta(fila, boton.visibleSiCampo);
    const esperado = boton.visibleSiValor ?? '';

    switch (boton.visibleSiOperador) {
      case 'EQ':
        return String(valor) === String(esperado);
      case 'NEQ':
        return String(valor) !== String(esperado);
      case 'IN':
        return esperado
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
          .includes(String(valor));
      case 'TRUE':
        return valor === true || String(valor).toLowerCase() === 'true';
      case 'FALSE':
        return valor === false || String(valor).toLowerCase() === 'false';
      default:
        return Boolean(valor);
    }
  }

  botonesVisibles(fila: UiFila): UiBoton[] {
    return this.botonesFila().filter((boton) => this.esBotonVisible(boton, fila));
  }

  /** Atenua filas inactivas (`activo === false`). */
  filaInactiva(fila: UiFila): boolean {
    return fila['activo'] === false;
  }

  private valorRuta(origen: unknown, ruta: string): unknown {
    let actual: unknown = origen;
    for (const parte of ruta.split('.')) {
      if (actual === null || actual === undefined) return undefined;
      actual = (actual as Record<string, unknown>)[parte];
    }
    return actual;
  }

  /** Lee `campo.subcampo[+campo]` dentro de la propia fila. */
  private leerRefEnFila(fila: UiFila, ref: string): string | null {
    const partes = ref
      .split('+')
      .map((parte) => parte.trim())
      .filter(Boolean);
    if (partes.length === 0) return null;

    const valores: string[] = [];
    for (const parte of partes) {
      let actual: unknown = fila;
      for (const segmento of parte.split('.')) {
        if (actual === null || actual === undefined) break;
        actual = (actual as Record<string, unknown>)[segmento];
      }
      if (actual === null || actual === undefined || actual === '') continue;
      if (typeof actual === 'object') continue;
      valores.push(String(actual));
    }

    return valores.length > 0 ? valores.join(' · ') : null;
  }

  private catalogoDeRef(ref: string | null): { catalogo: string; campos: string } | null {
    const texto = (ref || '').trim();
    if (!texto) return null;
    const coincidencia = REFERENCIA_CATALOGO_REGEX.exec(texto);
    if (!coincidencia) return null;
    return { catalogo: coincidencia[1], campos: coincidencia[2] };
  }

  /** Fallback legible para una referencia sin resolver (nunca JSON de objeto). */
  private textoCrudoLookup(crudo: unknown): string {
    if (crudo === null || crudo === undefined || crudo === '') return '—';
    if (typeof crudo === 'object') {
      const objeto = crudo as Record<string, unknown>;
      for (const clave of ['nombre', 'label', 'descripcion', 'codigo', 'id']) {
        const valor = objeto[clave];
        if (valor !== null && valor !== undefined && valor !== '') return String(valor);
      }
      return '—';
    }
    return String(crudo);
  }

  private advertirLookupSinResolver(columna: UiColumna, ref: string): void {
    const clave = `${columna.codigo}:${ref}`;
    if (this.avisosLookup.has(clave)) return;
    this.avisosLookup.add(clave);
    console.warn(
      `🚀 ~ DynamicTableComponent ~ lookup sin resolver "${ref}" en columna ${columna.codigo}; se muestra el valor crudo.`
    );
  }

  alineacion(columna: UiColumna): string {
    switch (columna.alineacion) {
      case 'CENTRO':
        return 'text-center';
      case 'DER':
        return 'text-right';
      default:
        return 'text-left';
    }
  }

  claseBoton(boton: UiBoton): string {
    switch (boton.variante) {
      case 'DANGER':
        return 'bg-danger text-white hover:opacity-90';
      case 'SECONDARY':
        return 'border border-primary-light bg-white text-primary-dark hover:bg-hover';
      case 'ACCENT':
        return 'bg-accent-orange text-primary-dark hover:opacity-90';
      case 'GOLD':
        return 'bg-accent-gold text-primary-dark hover:opacity-90';
      case 'GHOST':
        return 'text-primary hover:bg-hover';
      default:
        return 'bg-primary text-white hover:opacity-90';
    }
  }

  alternarFila(columna: UiColumna, fila: UiFila, activo: boolean): void {
    this.alternar.emit({ columna, fila, activo, cuerpo: this.cuerpo() });
  }

  ejecutar(boton: UiBoton, fila: UiFila): void {
    this.accionFila.emit({ boton, fila, cuerpo: this.cuerpo() });
  }

  cambiarPagina(paginacion: IPagination): void {
    this.paginaChange.emit(paginacion.page);
  }
}
