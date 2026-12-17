import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CustomIconComponent } from '../../../../shared/components/custom-icon/custom-icon.component';
import { ModalGenericoComponent } from '../../../../shared/components/modal-generico/modal-generico';
import { UiAccion } from '../../../dynamic-ui/models/dynamic-ui.models';
import { DynamicUiService } from '../../../dynamic-ui/services/dynamic-ui.service';
import {
  AMBITOS_BOTON_UI,
  LAYOUTS_PANTALLA_UI,
  METODOS_HTTP_UI,
  ORIGENES_COLUMNA_UI,
  TIPOS_ACCION_UI,
  TIPOS_DATO_UI,
  TIPOS_PANTALLA_UI,
  UiIconoPermitido,
  UiMenuAdmin,
  UiPantallaAdmin,
  UiPermisoAdmin,
  VARIANTES_BOTON_UI,
  ALINEACIONES_UI,
} from '../../models/ui-builder.models';
import { FiltrosEditorComponent } from '../filtros-editor/filtros-editor';
import {
  crearModuloVacio,
  ModuloAccionBorrador,
  ModuloBorrador,
  ModuloBotonBorrador,
  ModuloColumnaBorrador,
  ModuloCuerpoBorrador,
  ModuloFiltroBorrador,
  nuevaClave,
} from '../../models/modulo-borrador.models';

export interface PasoSolicitudGuardado {
  borrador: ModuloBorrador;
}

/** Estado del modal de inspección/edición de una columna. */
export interface ColumnaModalState {
  cuerpo: ModuloCuerpoBorrador;
  columna: ModuloColumnaBorrador;
  modo: 'ver' | 'editar';
}

/** Estado del modal de inspección/edición de una acción. */
export interface AccionModalState {
  accion: ModuloAccionBorrador;
  modo: 'ver' | 'editar';
}

/** Estado del modal de inspección/edición de un botón. */
export interface BotonModalState {
  boton: ModuloBotonBorrador;
  modo: 'ver' | 'editar';
}

const CODIGO_REGEX = /^[A-Za-z0-9_]+$/;

/** Referencia a catálogo: `CATALOGO.campo` o `CATALOGO.campo+campo`. */
const LOOKUP_CATALOGO_REGEX =
  /^[A-Z][A-Z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*(?:\+[A-Za-z_][A-Za-z0-9_]*)?$/;
/** Ruta dentro de la fila: `relacion.campo` o `relacion.campo+campo`. */
const LOOKUP_RUTA_REGEX =
  /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+(?:\+[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)?$/;

/** Campos de auditoría que no se convierten en columnas automáticas. */
const CAMPOS_AUDITORIA = new Set(['created_at', 'updated_at', 'deleted_at']);

/** Catálogo destino conocido a partir del nombre base de la FK. */
const CATALOGOS_POR_FK: Record<string, string> = {
  funcionalidad: 'FUNCIONALIDADES',
  modulo: 'MODULOS',
  catalogo: 'CATALOGOS',
  catalogoPadre: 'CATALOGOS',
  empresa: 'EMPRESAS',
  sede: 'SEDES',
  usuario: 'USUARIOS',
  rol: 'ROLES',
  permiso: 'PERMISOS',
  moneda: 'MONEDAS',
  pais: 'PAISES',
};

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function esReferenciaLookupValida(ref: string): boolean {
  return LOOKUP_CATALOGO_REGEX.test(ref) || LOOKUP_RUTA_REGEX.test(ref);
}

/**
 * Asistente de 5 pasos del constructor.
 *
 * Mantiene el módulo completo en un borrador en memoria; no escribe nada hasta
 * que la página recibe `guardar` y llama a `/ui/admin/modulos`. Los pasos se
 * desbloquean cuando el anterior es válido y siempre se puede volver atrás.
 */
@Component({
  selector: 'app-modulo-wizard',
  standalone: true,
  imports: [
    FormsModule,
    CustomIconComponent,
    ModalGenericoComponent,
    FiltrosEditorComponent,
  ],
  templateUrl: './modulo-wizard.html',
  changeDetection: ChangeDetectionStrategy.Default,
})
export class ModuloWizardComponent {
  /** Borrador con el que se reinicia el asistente. */
  inicial = input<ModuloBorrador | null>(null);
  /** Cambia cuando la página quiere reiniciar el asistente. */
  resetKey = input<string>('');
  menus = input<UiMenuAdmin[]>([]);
  pantallas = input<UiPantallaAdmin[]>([]);
  iconos = input<UiIconoPermitido[]>([]);
  permisos = input<UiPermisoAdmin[]>([]);
  acciones = input<UiAccion[]>([]);
  ocupado = input(false);

  guardar = output<PasoSolicitudGuardado>();
  eliminar = output<boolean>();
  cambio = output<ModuloBorrador>();

  draft: ModuloBorrador = crearModuloVacio();
  paso = signal(1);
  mostrarErrores = signal(false);
  eliminarMenu = false;

  /** Modales de inspección/edición (columnas, acciones y botones). */
  columnaModal = signal<ColumnaModalState | null>(null);
  accionModal = signal<AccionModalState | null>(null);
  botonModal = signal<BotonModalState | null>(null);

  /** Claves de los cuerpos desplegados en el paso 3. */
  readonly cuerposAbiertos = signal<ReadonlySet<string>>(new Set<string>());

  private readonly dynamicUi = inject(DynamicUiService);

  /** Campos descubiertos por cuerpo (clave del borrador → nombres de campo). */
  private readonly camposDetectados = new Map<string, string[]>();
  /** Mensaje del último descubrimiento de columnas por cuerpo. */
  private readonly avisosColumnas = new Map<string, string>();
  /** Cuerpos con una consulta de detección en curso. */
  private readonly detectando = new Set<string>();
  /** Sugerencias de `lookupRef` por cuerpo (clave del borrador). */
  private readonly sugerenciasLookup = new Map<string, string[]>();

  private ultimaClave = '';

  readonly pasos = [
    { numero: 1, titulo: 'Menú', detalle: 'Menú o submenú' },
    { numero: 2, titulo: 'Pantalla', detalle: 'Metadatos y layout' },
    { numero: 3, titulo: 'Cuerpo', detalle: 'Cuerpos y columnas' },
    { numero: 4, titulo: 'Acciones', detalle: 'Botones y acciones' },
    { numero: 5, titulo: 'Filtros', detalle: 'Barra de filtros' },
  ];

  readonly tiposPantalla = TIPOS_PANTALLA_UI;
  readonly layouts = LAYOUTS_PANTALLA_UI;
  readonly variantes = VARIANTES_BOTON_UI;
  readonly ambitos = AMBITOS_BOTON_UI;
  readonly tiposAccion = TIPOS_ACCION_UI;
  readonly origenes = ORIGENES_COLUMNA_UI;
  readonly tiposDato = TIPOS_DATO_UI;
  readonly alineaciones = ALINEACIONES_UI;
  readonly metodos = METODOS_HTTP_UI;

  constructor() {
    effect(() => {
      const clave = this.resetKey();
      if (!clave || clave === this.ultimaClave) return;

      this.ultimaClave = clave;
      const inicial = this.inicial();
      this.draft = inicial ? structuredClone(inicial) : crearModuloVacio();
      this.paso.set(1);
      this.mostrarErrores.set(false);
      this.eliminarMenu = false;
      this.camposDetectados.clear();
      this.avisosColumnas.clear();
      this.detectando.clear();
      this.sugerenciasLookup.clear();
      this.columnaModal.set(null);
      this.accionModal.set(null);
      this.botonModal.set(null);
      this.cuerposAbiertos.set(
        new Set(this.draft.cuerpos.slice(0, 1).map((cuerpo) => cuerpo.clave))
      );

      if (!this.esEdicion) this.draft.pantalla.orden = this.ordenPantallaSugerido();
    });
  }

  // ── Navegación ────────────────────────────────────────────────────────────

  get esEdicion(): boolean {
    return this.draft.pantalla.version !== undefined || !!this.draft.pantalla.id;
  }

  erroresPaso(numero: number): string[] {
    switch (numero) {
      case 1:
        return this.validarMenu();
      case 2:
        return this.validarPantalla();
      case 3:
        return this.validarCuerpos();
      case 4:
        return this.validarBotones();
      case 5:
        return this.validarFiltros();
      default:
        return [];
    }
  }

  get erroresActuales(): string[] {
    return this.erroresPaso(this.paso());
  }

  get puedeAvanzar(): boolean {
    return this.erroresActuales.length === 0;
  }

  get puedeGuardar(): boolean {
    return [1, 2, 3, 4, 5].every((numero) => this.erroresPaso(numero).length === 0);
  }

  get bloqueado(): boolean {
    return this.ocupado();
  }

  pasoCompletado(numero: number): boolean {
    return this.erroresPaso(numero).length === 0;
  }

  puedeIrA(numero: number): boolean {
    if (numero <= this.paso()) return true;
    for (let previo = 1; previo < numero; previo += 1) {
      if (this.erroresPaso(previo).length > 0) return false;
    }
    return true;
  }

  irA(numero: number): void {
    if (this.puedeIrA(numero)) {
      this.paso.set(numero);
      this.mostrarErrores.set(false);
    }
  }

  siguiente(): void {
    if (!this.puedeAvanzar) {
      this.mostrarErrores.set(true);
      return;
    }
    if (this.paso() < 5) {
      this.paso.update((paso) => paso + 1);
      this.mostrarErrores.set(false);
    }
  }

  anterior(): void {
    if (this.paso() > 1) {
      this.paso.update((paso) => paso - 1);
      this.mostrarErrores.set(false);
    }
  }

  finalizar(): void {
    if (!this.puedeGuardar) {
      this.mostrarErrores.set(true);
      // Lleva al primer paso con error para que el usuario lo vea.
      for (let numero = 1; numero <= 5; numero += 1) {
        if (this.erroresPaso(numero).length > 0) {
          this.paso.set(numero);
          break;
        }
      }
      return;
    }

    this.guardar.emit({ borrador: structuredClone(this.draft) });
  }

  pedirEliminar(): void {
    const mensaje = this.eliminarMenu
      ? 'Se eliminará el módulo y su menú (si no tiene dependencias). ¿Continuar?'
      : 'Se eliminará (lógicamente) el módulo y sus botones, filtros y cuerpos. ¿Continuar?';
    if (window.confirm(mensaje)) this.eliminar.emit(this.eliminarMenu);
  }

  tocar(): void {
    // El orden de la pantalla se asigna solo: es el último del mismo menú.
    if (!this.esEdicion) this.draft.pantalla.orden = this.ordenPantallaSugerido();
    this.cambio.emit(structuredClone(this.draft));
  }

  // ── Menú (paso 1) ─────────────────────────────────────────────────────────

  menuSeleccionado(): UiMenuAdmin | null {
    const id = this.draft.menu.menuId;
    return id ? this.menus().find((menu) => menu.id === id) ?? null : null;
  }

  padresDisponibles(): UiMenuAdmin[] {
    const excluir = new Set<string>();
    const actual = this.draft.menu.menuId;

    if (actual) {
      excluir.add(actual);
      let cambio = true;
      while (cambio) {
        cambio = false;
        for (const menu of this.menus()) {
          if (menu.parentMenuId && excluir.has(menu.parentMenuId) && !excluir.has(menu.id)) {
            excluir.add(menu.id);
            cambio = true;
          }
        }
      }
    }

    return this.menus().filter((menu) => menu.activo && !excluir.has(menu.id));
  }

  cambiarModoMenu(modo: ModuloBorrador['menu']['modo']): void {
    this.draft.menu.modo = modo;

    if (modo === 'CREAR') {
      this.draft.menu.menuId = null;
      this.tocar();
      return;
    }

    if (modo === 'EXISTENTE') {
      if (!this.draft.menu.menuId) {
        this.draft.menu.menuId = this.menus().find((menu) => menu.activo)?.id ?? null;
      }
      this.seleccionarMenuExistente();
      return;
    }

    this.tocar();
  }

  seleccionarMenuExistente(): void {
    const menu = this.menuSeleccionado();
    if (!menu) {
      this.tocar();
      return;
    }

    this.draft.menu.menuId = menu.id;
    this.draft.menu.label = menu.label;
    this.draft.menu.descripcion = menu.descripcion ?? '';
    this.draft.menu.pathWeb = menu.pathWeb ?? '';
    this.draft.menu.pathApp = menu.pathApp ?? '';
    this.draft.menu.icono = menu.icono;
    this.draft.menu.color = menu.color ?? 'black';
    this.draft.menu.principal = menu.principal;
    this.draft.menu.parentMenuId = menu.parentMenuId ?? null;
    this.draft.menu.orden = menu.orden ?? 0;
    this.draft.menu.activo = menu.activo;
    this.tocar();
  }

  alCambiarPrincipal(): void {
    if (this.draft.menu.principal) this.draft.menu.parentMenuId = null;
    this.tocar();
  }

  /** Ícono que se dibuja en la vista previa del Paso 1. */
  iconoMenuPrevio(): string {
    return this.draft.menu.icono.trim() || 'triangle-alert';
  }

  /** Color válido para `<input type="color">`, derivado de `menu.color`. */
  colorMenuPrevio(): string {
    return this.colorHex(this.draft.menu.color) ?? '#111111';
  }

  alCambiarIconoMenu(valor: string): void {
    this.draft.menu.icono = valor;
    this.tocar();
  }

  alCambiarColorMenu(valor: string): void {
    this.draft.menu.color = valor;
    this.tocar();
  }

  /** El backend exige el ícono registrado y activo en `ui.UiIconoPermitido`. */
  iconoMenuRegistrado(): boolean {
    return this.iconoRegistrado(this.draft.menu.icono);
  }

  private iconoRegistrado(nombre: string): boolean {
    const icono = nombre.trim().toLowerCase();
    if (!icono) return true;
    return this.iconos().some(
      (item) => item.nombre.trim().toLowerCase() === icono && item.activo
    );
  }

  private colorHex(valor: string | null | undefined): string | null {
    const color = (valor ?? '').trim().toLowerCase();
    if (!color) return null;

    const conNombre: Record<string, string> = {
      black: '#000000',
      white: '#ffffff',
      red: '#ef4444',
      blue: '#3b82f6',
      green: '#22c55e',
      gray: '#6b7280',
    };
    if (conNombre[color]) return conNombre[color];

    const corto = /^#([0-9a-f]{3})$/.exec(color);
    if (corto) {
      return `#${corto[1]
        .split('')
        .map((caracter) => caracter + caracter)
        .join('')}`;
    }

    return /^#[0-9a-f]{6}$/.test(color) ? color : null;
  }

  // ── Pantalla (paso 2) ─────────────────────────────────────────────────────

  /**
   * Orden que le corresponde a la pantalla: después de la última pantalla del
   * mismo menú. Es de solo lectura en el asistente.
   */
  ordenPantallaSugerido(): number {
    const menuId = this.draft.menu.menuId;
    const propias = this.pantallas().filter(
      (pantalla) => pantalla.menuId === menuId && pantalla.id !== this.draft.pantalla.id
    );
    const maximo = propias.reduce(
      (max, pantalla) => Math.max(max, pantalla.orden ?? 0),
      0
    );
    return maximo + 1;
  }

  ordenPantallaMostrado(): number {
    return this.esEdicion ? this.draft.pantalla.orden : this.ordenPantallaSugerido();
  }

  /** Ícono que se dibuja en la vista previa del Paso 2. */
  iconoPantallaPrevio(): string {
    return (this.draft.pantalla.iconoOverride ?? '').trim() || this.iconoMenuPrevio();
  }

  alCambiarIconoPantalla(valor: string): void {
    this.draft.pantalla.iconoOverride = valor.trim() ? valor : null;
    this.tocar();
  }

  iconoPantallaRegistrado(): boolean {
    return this.iconoRegistrado(this.draft.pantalla.iconoOverride ?? '');
  }

  /** Ícono que se dibuja en la vista previa de un botón del Paso 4. */
  iconoBotonPrevio(boton: ModuloBotonBorrador): string {
    return boton.icono.trim() || 'circle-dashed';
  }

  alCambiarIconoBoton(boton: ModuloBotonBorrador, valor: string): void {
    boton.icono = valor;
    this.tocar();
  }

  iconoBotonRegistrado(boton: ModuloBotonBorrador): boolean {
    return this.iconoRegistrado(boton.icono);
  }

  // ── Cuerpos y columnas (paso 3) ───────────────────────────────────────────

  agregarCuerpo(): void {
    const cuerpo: ModuloCuerpoBorrador = {
      clave: nuevaClave('cuerpo'),
      codigo: '',
      titulo: '',
      tipo: 'TABLA',
      componenteCodigo: '',
      endpointDatos: '',
      metodoDatos: 'GET',
      paginado: true,
      campoIdFila: '',
      campoTotal: '',
      ordenPorDefecto: '',
      paramsFijosJson: '',
      permisoId: null,
      orden: this.draft.cuerpos.length + 1,
      esPredeterminado: this.draft.cuerpos.length === 0,
      visible: true,
      activo: true,
      columnas: [],
    };

    this.draft.cuerpos.push(cuerpo);
    this.cuerposAbiertos.update((abiertos) => new Set(abiertos).add(cuerpo.clave));
    this.tocar();
  }

  quitarCuerpo(indice: number): void {
    const cuerpo = this.draft.cuerpos[indice];
    this.draft.cuerpos.splice(indice, 1);
    if (!this.draft.cuerpos.some((item) => item.esPredeterminado)) {
      const primero = this.draft.cuerpos[0];
      if (primero) primero.esPredeterminado = true;
    }
    if (cuerpo) {
      this.cuerposAbiertos.update((abiertos) => {
        const copia = new Set(abiertos);
        copia.delete(cuerpo.clave);
        return copia;
      });
    }
    this.tocar();
  }

  cuerpoAbierto(cuerpo: ModuloCuerpoBorrador): boolean {
    return this.cuerposAbiertos().has(cuerpo.clave);
  }

  alternarCuerpo(cuerpo: ModuloCuerpoBorrador): void {
    this.cuerposAbiertos.update((abiertos) => {
      const copia = new Set(abiertos);
      if (copia.has(cuerpo.clave)) copia.delete(cuerpo.clave);
      else copia.add(cuerpo.clave);
      return copia;
    });
  }

  marcarPredeterminado(indice: number): void {
    this.draft.cuerpos.forEach((cuerpo, i) => {
      cuerpo.esPredeterminado = i === indice;
    });
    this.tocar();
  }

  agregarColumna(cuerpo: ModuloCuerpoBorrador): void {
    const columna: ModuloColumnaBorrador = {
      clave: nuevaClave('columna'),
      codigo: '',
      etiqueta: '',
      origen: 'CAMPO',
      campoCodigo: '',
      lookupRef: '',
      tipoDato: 'TEXTO',
      alineacion: 'IZQ',
      anchoPx: null,
      permisoId: null,
      orden: cuerpo.columnas.length + 1,
      visible: true,
      activo: true,
    };

    cuerpo.columnas.push(columna);
    this.tocar();
  }

  quitarColumna(cuerpo: ModuloCuerpoBorrador, indice: number): void {
    const columna = cuerpo.columnas[indice];
    cuerpo.columnas.splice(indice, 1);
    if (columna && this.columnaModal()?.columna === columna) this.columnaModal.set(null);
    this.tocar();
  }

  // ── Descubrimiento de columnas (paso 3) ───────────────────────────────────

  camposDeCuerpo(cuerpo: ModuloCuerpoBorrador): string[] {
    return this.camposDetectados.get(cuerpo.clave) ?? [];
  }

  avisoColumnas(cuerpo: ModuloCuerpoBorrador): string {
    return this.avisosColumnas.get(cuerpo.clave) ?? '';
  }

  sugerenciasLookupDeCuerpo(cuerpo: ModuloCuerpoBorrador): string[] {
    return this.sugerenciasLookup.get(cuerpo.clave) ?? [];
  }

  detectandoColumnas(cuerpo: ModuloCuerpoBorrador): boolean {
    return this.detectando.has(cuerpo.clave);
  }

  /** Detecta al salir del endpoint solo si el cuerpo aún no tiene columnas. */
  detectarColumnasSiVacio(cuerpo: ModuloCuerpoBorrador): void {
    if (cuerpo.columnas.length === 0) void this.detectarColumnas(cuerpo);
  }

  /**
   * Consulta el endpoint del cuerpo y crea las columnas que falten.
   * Los campos `*Id` se crean directamente con origen `LOOKUP`.
   */
  async detectarColumnas(cuerpo: ModuloCuerpoBorrador): Promise<void> {
    const endpoint = cuerpo.endpointDatos.trim();
    if (!endpoint) {
      this.avisosColumnas.set(
        cuerpo.clave,
        'Indique el endpoint de datos antes de detectar columnas.'
      );
      return;
    }
    if (this.detectando.has(cuerpo.clave)) return;

    this.detectando.add(cuerpo.clave);

    try {
      const filas = await this.dynamicUi.muestrearEndpoint(endpoint, cuerpo.metodoDatos);
      if (filas.length === 0) {
        this.avisosColumnas.set(
          cuerpo.clave,
          'El endpoint no devolvió filas: agregue las columnas manualmente.'
        );
        return;
      }

      const campos = Object.keys(filas[0] ?? {});
      this.camposDetectados.set(cuerpo.clave, campos);

      if (!cuerpo.campoIdFila && campos.includes('id')) cuerpo.campoIdFila = 'id';
      if (!cuerpo.campoTotal) cuerpo.campoTotal = 'metadata.total';

      const creadas = this.generarColumnas(cuerpo, campos, filas[0] ?? {});
      const lookups = creadas.filter((columna) => columna.origen === 'LOOKUP');

      this.avisosColumnas.set(
        cuerpo.clave,
        lookups.length > 0
          ? `Se detectaron ${campos.length} campos y se crearon ${creadas.length} columnas. ${lookups.length} relación(es) se crearon como LOOKUP con una referencia sugerida; revísela en cada columna si es necesario.`
          : `Se detectaron ${campos.length} campos y se crearon ${creadas.length} columnas.`
      );

      this.tocar();
    } finally {
      this.detectando.delete(cuerpo.clave);
    }
  }

  /**
   * Crea columnas para los campos nuevos.
   *
   * - `*Id`: FK → LOOKUP. Si la fila trae el objeto relacionado usa una ruta
   *   relativa (`funcionalidad.nombre`); si no, infiere el catálogo conocido
   *   (`FUNCIONALIDADES.nombre`).
   * - Objeto anidado sin FK acompañante: LOOKUP con ruta relativa.
   */
  private generarColumnas(
    cuerpo: ModuloCuerpoBorrador,
    campos: string[],
    muestra: Record<string, unknown>
  ): ModuloColumnaBorrador[] {
    const existentes = new Set(
      cuerpo.columnas
        .map((columna) => columna.campoCodigo.trim().toLowerCase())
        .filter(Boolean)
    );
    const objetos = new Set(campos.filter((campo) => esObjetoPlano(muestra[campo])));
    // Campo hermano de una FK (`funcionalidad` junto a `funcionalidadId`): puede
    // venir `null` en la muestra, pero sigue siendo la relación ya cubierta por la FK.
    const relacionesConFk = new Set(campos.filter((campo) => campos.includes(`${campo}Id`)));
    const creadas: ModuloColumnaBorrador[] = [];
    const sugerencias = new Set<string>();

    for (const campo of campos) {
      if (campo === 'id' || CAMPOS_AUDITORIA.has(campo)) continue;
      if (existentes.has(campo.toLowerCase())) continue;
      // El campo relación ya se muestra a través de su FK como LOOKUP.
      if (relacionesConFk.has(campo)) continue;

      const esFk = /Id$/.test(campo) && campo.length > 2;
      const esObjeto = objetos.has(campo);
      const esLookup = esFk || esObjeto;

      let campoCodigo = campo;
      let lookupRef = '';
      let etiqueta = this.etiquetaDeCampo(campo);
      let tipoDato: ModuloColumnaBorrador['tipoDato'] = 'TEXTO';

      if (esFk) {
        const base = campo.slice(0, -2);
        const objetoRelacionado = muestra[base];
        const catalogo = this.catalogoParaFk(base);
        const campoCatalogo = catalogo === 'CATALOGOS' ? 'nombre+codigo' : 'nombre';
        etiqueta = this.etiquetaDeCampo(base);

        if (campos.includes(base)) {
          const campoLegible = esObjetoPlano(objetoRelacionado)
            ? this.campoLegibleDeObjeto(objetoRelacionado)
            : campoCatalogo;
          lookupRef = `${base}.${campoLegible}`;
          sugerencias.add(lookupRef);
          sugerencias.add(`${base}.nombre`);
          sugerencias.add(`${base}.codigo`);
          sugerencias.add(`${base}.nombre+codigo`);
        }

        if (!lookupRef) lookupRef = `${catalogo}.${campoCatalogo}`;
        sugerencias.add(`${catalogo}.${campoCatalogo}`);
        sugerencias.add(`${catalogo}.nombre`);
      } else if (esObjeto) {
        const objeto = muestra[campo] as Record<string, unknown>;
        const campoLegible = this.campoLegibleDeObjeto(objeto);
        lookupRef = `${campo}.${campoLegible}`;
        campoCodigo = campo;
        etiqueta = this.etiquetaDeCampo(campo);
        sugerencias.add(lookupRef);
        sugerencias.add(`${campo}.nombre`);
        sugerencias.add(`${campo}.codigo`);
        sugerencias.add(`${campo}.nombre+codigo`);
      } else {
        tipoDato = this.tipoDatoDe(campo, muestra[campo]);
      }

      creadas.push({
        clave: nuevaClave('columna'),
        codigo: this.codigoDeCampo(campo),
        etiqueta,
        origen: esLookup ? 'LOOKUP' : 'CAMPO',
        campoCodigo,
        lookupRef,
        tipoDato,
        alineacion: this.alineacionDe(tipoDato),
        anchoPx: tipoDato === 'BOOLEAN_SWITCH' ? 80 : null,
        permisoId: null,
        orden: cuerpo.columnas.length + creadas.length + 1,
        visible: true,
        activo: true,
      });
    }

    if (sugerencias.size > 0) {
      this.sugerenciasLookup.set(cuerpo.clave, [...sugerencias].sort());
    }

    cuerpo.columnas.push(...creadas);
    return creadas;
  }

  /** Primer campo legible presente en un objeto anidado. */
  private campoLegibleDeObjeto(objeto: Record<string, unknown>): string {
    for (const clave of ['nombre', 'label', 'descripcion', 'codigo', 'id']) {
      const valor = objeto[clave];
      if (valor !== null && valor !== undefined && valor !== '' && typeof valor !== 'object') {
        return clave;
      }
    }
    return 'nombre';
  }

  /** Catálogo destino sugerido a partir del nombre base de la FK. */
  private catalogoParaFk(base: string): string {
    const conocido = CATALOGOS_POR_FK[base];
    if (conocido) return conocido;
    if (CATALOGOS_POR_FK[base.toLowerCase()]) return CATALOGOS_POR_FK[base.toLowerCase()];

    const snake = base.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
    return `${snake}S`;
  }

  private codigoDeCampo(campo: string): string {
    return campo
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .toUpperCase();
  }

  private etiquetaDeCampo(campo: string): string {
    const palabras = campo
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .trim()
      .split(/\s+/);

    return palabras
      .map((palabra, indice) =>
        indice === 0
          ? palabra.charAt(0).toUpperCase() + palabra.slice(1)
          : palabra.toLowerCase()
      )
      .join(' ');
  }

  private tipoDatoDe(
    campo: string,
    valor: unknown
  ): ModuloColumnaBorrador['tipoDato'] {
    if (typeof valor === 'boolean') return 'BOOLEAN_SWITCH';
    if (typeof valor === 'number') return 'NUMERO';
    if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(valor)) return 'FECHA';
    if (campo.toLowerCase() === 'codigo') return 'CODIGO';
    return 'TEXTO';
  }

  private alineacionDe(
    tipoDato: ModuloColumnaBorrador['tipoDato']
  ): ModuloColumnaBorrador['alineacion'] {
    if (tipoDato === 'BOOLEAN_SWITCH') return 'CENTRO';
    if (tipoDato === 'NUMERO' || tipoDato === 'MONEDA') return 'DER';
    return 'IZQ';
  }

  /** Ajusta alineación y ancho a valores coherentes con el tipo de dato. */
  alCambiarTipoDato(
    columna: ModuloColumnaBorrador,
    tipoDato: ModuloColumnaBorrador['tipoDato']
  ): void {
    columna.tipoDato = tipoDato;
    columna.alineacion = this.alineacionDe(tipoDato);
    if (tipoDato === 'BOOLEAN_SWITCH') columna.anchoPx = columna.anchoPx ?? 80;
    this.tocar();
  }

  cambiarCampoIdFila(cuerpo: ModuloCuerpoBorrador, campo: string): void {
    cuerpo.campoIdFila = campo;
    this.tocar();
  }

  // ── Orden por defecto (paso 3) ────────────────────────────────────────────

  campoOrdenPorDefecto(cuerpo: ModuloCuerpoBorrador): string {
    return (cuerpo.ordenPorDefecto || '').split(':')[0] ?? '';
  }

  direccionOrdenPorDefecto(cuerpo: ModuloCuerpoBorrador): 'asc' | 'desc' {
    return (cuerpo.ordenPorDefecto || '').split(':')[1] === 'desc' ? 'desc' : 'asc';
  }

  cambiarCampoOrden(cuerpo: ModuloCuerpoBorrador, campo: string): void {
    cuerpo.ordenPorDefecto = campo
      ? `${campo}:${this.direccionOrdenPorDefecto(cuerpo)}`
      : '';
    this.tocar();
  }

  alternarDireccionOrden(cuerpo: ModuloCuerpoBorrador): void {
    const campo = this.campoOrdenPorDefecto(cuerpo);
    if (!campo) return;
    const direccion = this.direccionOrdenPorDefecto(cuerpo) === 'desc' ? 'asc' : 'desc';
    cuerpo.ordenPorDefecto = `${campo}:${direccion}`;
    this.tocar();
  }

  /** Mantiene `orden` en 1 o más al editarlo a mano. */
  cambiarOrden(item: { orden: number }, valor: number | string): void {
    const numero = Math.floor(Number(valor));
    item.orden = Number.isFinite(numero) && numero >= 1 ? numero : 1;
    this.tocar();
  }

  // ── Modales de columnas, acciones y botones ───────────────────────────────

  abrirColumna(
    cuerpo: ModuloCuerpoBorrador,
    columna: ModuloColumnaBorrador,
    modo: 'ver' | 'editar'
  ): void {
    this.columnaModal.set({ cuerpo, columna, modo });
  }

  cerrarColumna(): void {
    this.columnaModal.set(null);
  }

  abrirAccion(accion: ModuloAccionBorrador, modo: 'ver' | 'editar'): void {
    this.accionModal.set({ accion, modo });
  }

  cerrarAccion(): void {
    this.accionModal.set(null);
  }

  abrirBoton(boton: ModuloBotonBorrador, modo: 'ver' | 'editar'): void {
    this.botonModal.set({ boton, modo });
  }

  cerrarBoton(): void {
    this.botonModal.set(null);
  }

  resumenColumna(columna: ModuloColumnaBorrador): Array<{ etiqueta: string; valor: string }> {
    return [
      { etiqueta: 'Código', valor: columna.codigo || '—' },
      { etiqueta: 'Etiqueta', valor: columna.etiqueta || '—' },
      { etiqueta: 'Origen', valor: columna.origen },
      { etiqueta: 'Campo', valor: columna.campoCodigo || '—' },
      { etiqueta: 'Lookup', valor: columna.lookupRef || '—' },
      { etiqueta: 'Tipo de dato', valor: columna.tipoDato },
      { etiqueta: 'Alineación', valor: columna.alineacion },
      { etiqueta: 'Ancho', valor: columna.anchoPx ? `${columna.anchoPx}px` : 'Automático' },
      { etiqueta: 'Orden', valor: String(columna.orden) },
      { etiqueta: 'Permiso', valor: this.nombrePermiso(columna.permisoId) },
      { etiqueta: 'Visible', valor: columna.visible ? 'Sí' : 'No' },
      { etiqueta: 'Activo', valor: columna.activo ? 'Sí' : 'No' },
    ];
  }

  resumenAccion(accion: ModuloAccionBorrador): Array<{ etiqueta: string; valor: string }> {
    return [
      { etiqueta: 'Código', valor: accion.codigo || '—' },
      { etiqueta: 'Tipo', valor: accion.tipo },
      { etiqueta: 'Ejecución', valor: accion.ejecucion },
      { etiqueta: 'Descripción', valor: accion.descripcion || '—' },
      { etiqueta: 'Manejador', valor: accion.manejadorCodigo || '—' },
      { etiqueta: 'Endpoint', valor: accion.endpoint || '—' },
      { etiqueta: 'Método', valor: accion.metodoHttp || '—' },
      { etiqueta: 'Parámetros JSON', valor: accion.parametrosJson || '—' },
      { etiqueta: 'Requiere confirmación', valor: accion.requiereConfirmacion ? 'Sí' : 'No' },
      { etiqueta: 'Título confirmación', valor: accion.confirmacionTitulo || '—' },
      { etiqueta: 'Texto confirmación', valor: accion.confirmacionTexto || '—' },
      { etiqueta: 'Activo', valor: accion.activo ? 'Sí' : 'No' },
    ];
  }

  esAccionExistente(accion: ModuloAccionBorrador): boolean {
    return !!accion.id;
  }

  jsonAccionInvalido(accion: ModuloAccionBorrador): boolean {
    const texto = accion.parametrosJson.trim();
    if (!texto) return false;
    try {
      JSON.parse(texto);
      return false;
    } catch {
      return true;
    }
  }

  resumenBoton(boton: ModuloBotonBorrador): Array<{ etiqueta: string; valor: string }> {
    const accion = this.accionesSeleccionables.find(
      (opcion) => opcion.valor === this.valorAccion(boton)
    );

    return [
      { etiqueta: 'Código', valor: boton.codigo || '—' },
      { etiqueta: 'Etiqueta', valor: boton.etiqueta || '—' },
      { etiqueta: 'Cuerpo / pestaña', valor: this.nombreCuerpo(boton.cuerpoId) },
      { etiqueta: 'Acción', valor: accion?.etiqueta ?? 'Sin acción' },
      { etiqueta: 'Ícono', valor: boton.icono || 'Sin ícono' },
      { etiqueta: 'Variante', valor: boton.variante },
      { etiqueta: 'Ámbito', valor: boton.ambito },
      { etiqueta: 'Orden', valor: String(boton.orden) },
      { etiqueta: 'Permiso', valor: this.nombrePermiso(boton.permisoId) },
      { etiqueta: 'Tooltip', valor: boton.tooltip || '—' },
      { etiqueta: 'Visible', valor: boton.visible ? 'Sí' : 'No' },
      { etiqueta: 'Solo escritorio', valor: boton.soloEscritorio ? 'Sí' : 'No' },
      { etiqueta: 'Activo', valor: boton.activo ? 'Sí' : 'No' },
    ];
  }

  // ── Acciones y botones (paso 4) ───────────────────────────────────────────

  get accionesSeleccionables(): Array<{ valor: string; etiqueta: string }> {
    const existentes = this.acciones().map((accion) => ({
      valor: `id:${accion.id}`,
      etiqueta: `${accion.codigo} (existente)`,
    }));

    const nuevas = this.draft.acciones
      .filter((accion) => !accion.id)
      .map((accion) => ({
        valor: `clave:${accion.clave}`,
        etiqueta: `${accion.codigo || '(sin código)'} (nueva)`,
      }));

    return [...existentes, ...nuevas];
  }

  valorAccion(boton: ModuloBotonBorrador): string {
    if (boton.accionId) return `id:${boton.accionId}`;
    if (boton.accionClave) return `clave:${boton.accionClave}`;
    return '';
  }

  asignarAccion(boton: ModuloBotonBorrador, valor: string): void {
    boton.accionId = null;
    boton.accionClave = null;

    if (valor.startsWith('id:')) boton.accionId = valor.slice(3);
    if (valor.startsWith('clave:')) boton.accionClave = valor.slice(6);

    this.tocar();
  }

  agregarAccion(): void {
    const accion: ModuloAccionBorrador = {
      clave: nuevaClave('accion'),
      codigo: '',
      descripcion: '',
      tipo: 'ABRIR_MODAL',
      ejecucion: 'CLIENTE',
      manejadorCodigo: '',
      endpoint: '',
      metodoHttp: '',
      parametrosJson: '',
      requiereConfirmacion: false,
      confirmacionTitulo: '',
      confirmacionTexto: '',
      activo: true,
    };

    this.draft.acciones.push(accion);
    this.tocar();
  }

  quitarAccion(indice: number): void {
    const accion = this.draft.acciones[indice];
    if (!accion || accion.id) return;

    for (const boton of this.draft.botones) {
      if (boton.accionClave === accion.clave) boton.accionClave = null;
    }

    this.draft.acciones.splice(indice, 1);
    if (this.accionModal()?.accion === accion) this.accionModal.set(null);
    this.tocar();
  }

  /** Cuerpos activos y visibles ya persistidos a los que se puede asignar el botón. */
  cuerposConId(): ModuloCuerpoBorrador[] {
    return this.draft.cuerpos.filter((cuerpo) => !!cuerpo.id && cuerpo.visible && cuerpo.activo);
  }

  nombreCuerpo(cuerpoId: string | null): string {
    if (!cuerpoId) return 'Global (todos)';
    const cuerpo = this.draft.cuerpos.find((item) => item.id === cuerpoId);
    return cuerpo ? (cuerpo.titulo || cuerpo.codigo) : cuerpoId;
  }

  agregarBoton(): void {
    const boton: ModuloBotonBorrador = {
      clave: nuevaClave('boton'),
      cuerpoId: null,
      codigo: '',
      etiqueta: '',
      icono: '',
      variante: 'PRIMARY',
      ambito: 'CABECERA',
      orden: this.draft.botones.length + 1,
      accionId: null,
      accionClave: this.draft.acciones.find((accion) => !accion.id)?.clave ?? null,
      permisoId: null,
      tooltip: '',
      visibleSiCampo: '',
      visibleSiOperador: '',
      visibleSiValor: '',
      soloEscritorio: false,
      visible: true,
      activo: true,
    };

    this.draft.botones.push(boton);
    this.tocar();
  }

  quitarBoton(indice: number): void {
    const boton = this.draft.botones[indice];
    this.draft.botones.splice(indice, 1);
    if (boton && this.botonModal()?.boton === boton) this.botonModal.set(null);
    this.tocar();
  }

  // ── Filtros (paso 5) ──────────────────────────────────────────────────────

  /** Recibe la lista editada por `app-filtros-editor` y refresca la vista previa. */
  alCambiarFiltros(filtros: ModuloFiltroBorrador[]): void {
    this.draft.filtros = filtros;
    this.tocar();
  }

  // ── Validaciones ──────────────────────────────────────────────────────────

  private validarMenu(): string[] {
    const errores: string[] = [];
    const menu = this.draft.menu;

    if (menu.modo === 'EXISTENTE') {
      if (!menu.menuId) {
        errores.push('Seleccione el menú existente que se asociará al módulo.');
      } else if (!this.menus().some((item) => item.id === menu.menuId)) {
        errores.push('El menú seleccionado ya no existe.');
      }
      return errores;
    }

    if (menu.label.trim().length < 3 || menu.label.trim().length > 30) {
      errores.push('El label del menú debe tener entre 3 y 30 caracteres.');
    }
    if (menu.descripcion.trim().length < 3 || menu.descripcion.trim().length > 255) {
      errores.push('La descripción del menú debe tener entre 3 y 255 caracteres.');
    }
    if (!menu.pathWeb.trim()) errores.push('El path web es obligatorio.');
    if (!menu.pathApp.trim()) errores.push('El path de la aplicación es obligatorio.');
    if (!menu.icono.trim()) errores.push('Indique el ícono del menú.');
    if (menu.principal && menu.parentMenuId) {
      errores.push('Un menú principal no puede tener menú padre.');
    }
    if (!menu.principal && !menu.parentMenuId) {
      errores.push('Un submenú requiere un menú padre.');
    }
    if (menu.parentMenuId) {
      const padre = this.menus().find((item) => item.id === menu.parentMenuId);
      if (menu.parentMenuId === menu.menuId) {
        errores.push('Un menú no puede ser su propio padre.');
      } else if (!padre) {
        errores.push('El menú padre seleccionado no existe.');
      } else if (!padre.activo) {
        errores.push('El menú padre seleccionado está inactivo.');
      } else if (this.generaCicloMenu(menu.menuId, menu.parentMenuId)) {
        errores.push('El menú padre seleccionado es un submenú del menú actual; se generaría un ciclo jerárquico.');
      }
    }

    return errores;
  }

  /** Indica si asignar `parentId` como padre de `menuId` crea un ciclo jerárquico. */
  private generaCicloMenu(menuId: string | null | undefined, parentId: string): boolean {
    if (!menuId) return false;

    const porId = new Map<string, UiMenuAdmin>();
    for (const item of this.menus()) {
      if (item.id) porId.set(item.id, item);
    }

    const visitados = new Set<string>();
    let actualId: string | null | undefined = parentId;
    while (actualId && !visitados.has(actualId)) {
      if (actualId === menuId) return true;
      visitados.add(actualId);
      actualId = porId.get(actualId)?.parentMenuId ?? null;
    }

    return false;
  }

  private validarPantalla(): string[] {
    const errores: string[] = [];
    const pantalla = this.draft.pantalla;

    if (!pantalla.codigo.trim()) {
      errores.push('El código de la pantalla es obligatorio.');
    } else if (!CODIGO_REGEX.test(pantalla.codigo.trim())) {
      errores.push('El código solo admite letras, números y guion bajo.');
    }

    if (pantalla.tipo === 'ESPECIAL' && !pantalla.componenteCodigo?.trim()) {
      errores.push('Una pantalla ESPECIAL requiere el código del componente.');
    }

    return errores;
  }

  private validarCuerpos(): string[] {
    const errores: string[] = [];
    const codigos = new Set<string>();
    let predeterminados = 0;

    this.draft.cuerpos.forEach((cuerpo, indice) => {
      const prefijo = `Cuerpo ${indice + 1}`;
      const codigo = cuerpo.codigo.trim().toUpperCase();

      if (!codigo) {
        errores.push(`${prefijo}: el código es obligatorio.`);
      } else if (!CODIGO_REGEX.test(codigo)) {
        errores.push(`${prefijo}: el código solo admite letras, números y guion bajo.`);
      } else if (codigos.has(codigo)) {
        errores.push(`${prefijo}: el código ${codigo} está repetido.`);
      } else {
        codigos.add(codigo);
      }

      if (cuerpo.tipo === 'TABLA') {
        if (!cuerpo.endpointDatos.trim()) {
          errores.push(`${prefijo}: un cuerpo TABLA requiere endpoint de datos.`);
        }
      } else if (!cuerpo.componenteCodigo.trim()) {
        errores.push(`${prefijo}: un cuerpo COMPONENTE requiere el código del componente.`);
      }

      const params = cuerpo.paramsFijosJson.trim();
      if (params) {
        try {
          const parsed = JSON.parse(params);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            errores.push(`${prefijo}: los parámetros fijos deben ser un objeto JSON.`);
          }
        } catch {
          errores.push(`${prefijo}: los parámetros fijos no son un JSON válido.`);
        }
      }

      if (cuerpo.esPredeterminado) predeterminados += 1;

      const codigosColumnas = new Set<string>();
      cuerpo.columnas.forEach((columna, i) => {
        const codigoColumna = columna.codigo.trim().toUpperCase();

        if (!codigoColumna) {
          errores.push(`${prefijo}, columna ${i + 1}: el código es obligatorio.`);
        } else if (!CODIGO_REGEX.test(codigoColumna)) {
          errores.push(`${prefijo}, columna ${i + 1}: código inválido.`);
        } else if (codigosColumnas.has(codigoColumna)) {
          errores.push(`${prefijo}, columna ${i + 1}: código repetido.`);
        } else {
          codigosColumnas.add(codigoColumna);
        }

        if (!columna.etiqueta.trim()) {
          errores.push(`${prefijo}, columna ${i + 1}: la etiqueta es obligatoria.`);
        }
        if (columna.origen === 'CAMPO' && !columna.campoCodigo.trim()) {
          errores.push(`${prefijo}, columna ${i + 1}: indique el campo de la fila.`);
        }
        if (columna.origen === 'LOOKUP') {
          if (!columna.campoCodigo.trim()) {
            errores.push(`${prefijo}, columna ${i + 1}: indique el campo de la fila para el lookup.`);
          }
          const ref = columna.lookupRef.trim();
          if (!ref) {
            errores.push(
              `${prefijo}, columna ${i + 1}: indique la referencia del lookup (p. ej. funcionalidad.nombre o FUNCIONALIDADES.nombre).`
            );
          } else if (!esReferenciaLookupValida(ref)) {
            errores.push(
              `${prefijo}, columna ${i + 1}: referencia de lookup inválida. Use CATALOGO.campo[+campo] o una ruta de la fila como funcionalidad.nombre.`
            );
          }
        }
      });
    });

    if (predeterminados > 1) errores.push('Solo puede haber un cuerpo predeterminado.');

    return errores;
  }

  private validarBotones(): string[] {
    const errores: string[] = [];
    const codigosAccion = new Set<string>();

    this.draft.acciones.forEach((accion, indice) => {
      const codigo = accion.codigo.trim().toUpperCase();

      if (!codigo) {
        errores.push(`Acción ${indice + 1}: el código es obligatorio.`);
      } else if (!CODIGO_REGEX.test(codigo)) {
        errores.push(`Acción ${indice + 1}: el código solo admite letras, números y guion bajo.`);
      } else if (codigosAccion.has(codigo)) {
        errores.push(`Acción ${indice + 1}: el código ${codigo} está repetido.`);
      } else {
        codigosAccion.add(codigo);
      }

      if (accion.ejecucion === 'SERVIDOR') {
        if (!accion.endpoint.trim()) {
          errores.push(`Acción ${indice + 1}: una acción de servidor requiere endpoint.`);
        }
        if (!accion.metodoHttp) {
          errores.push(`Acción ${indice + 1}: una acción de servidor requiere método HTTP.`);
        }
      }

      if (this.jsonAccionInvalido(accion)) {
        errores.push(`Acción ${indice + 1}: los parámetros JSON no son válidos.`);
      }
    });

    const codigosBoton = new Set<string>();

    this.draft.botones.forEach((boton, indice) => {
      const prefijo = `Botón ${indice + 1}`;
      const codigo = boton.codigo.trim().toUpperCase();

      if (!codigo) {
        errores.push(`${prefijo}: el código es obligatorio.`);
      } else if (!CODIGO_REGEX.test(codigo)) {
        errores.push(`${prefijo}: el código solo admite letras, números y guion bajo.`);
      } else if (codigosBoton.has(codigo)) {
        errores.push(`${prefijo}: el código ${codigo} está repetido.`);
      } else {
        codigosBoton.add(codigo);
      }

      if (!boton.etiqueta.trim()) errores.push(`${prefijo}: la etiqueta es obligatoria.`);
      if (!boton.accionId && !boton.accionClave) {
        errores.push(`${prefijo}: seleccione o cree una acción.`);
      }
    });

    return errores;
  }

  private validarFiltros(): string[] {
    const errores: string[] = [];
    const codigos = new Set<string>();
    const ordenes = new Set<number>();

    this.draft.filtros.forEach((filtro, indice) => {
      const prefijo = `Filtro ${indice + 1}`;
      const codigo = filtro.codigo.trim().toUpperCase();

      if (!codigo) {
        errores.push(`${prefijo}: el código es obligatorio.`);
      } else if (!CODIGO_REGEX.test(codigo)) {
        errores.push(`${prefijo}: el código solo admite letras, números y guion bajo.`);
      } else if (codigos.has(codigo)) {
        errores.push(`${prefijo}: el código ${codigo} está repetido.`);
      } else {
        codigos.add(codigo);
      }

      if (!filtro.etiqueta.trim()) errores.push(`${prefijo}: la etiqueta es obligatoria.`);
      if (!filtro.campoQuery.trim()) errores.push(`${prefijo}: indique el campo de query.`);

      const orden = Math.floor(Number(filtro.orden));
      if (!Number.isFinite(orden) || orden < 1) {
        errores.push(`${prefijo}: el orden debe ser un entero mayor o igual a 1.`);
      } else if (ordenes.has(orden)) {
        errores.push(`${prefijo}: el orden ${orden} está repetido.`);
      } else {
        ordenes.add(orden);
      }

      if (
        (filtro.fuenteTipo === 'CATALOGO' ||
          filtro.fuenteTipo === 'ENDPOINT' ||
          filtro.fuenteTipo === 'DEPENDIENTE') &&
        !filtro.fuenteRef.trim()
      ) {
        errores.push(`${prefijo}: indique la fuente (fuenteRef) para ${filtro.fuenteTipo}.`);
      }

      if (filtro.dependerDeClave) {
        const existe = this.draft.filtros.some((otro) => otro.clave === filtro.dependerDeClave);
        if (!existe || filtro.dependerDeClave === filtro.clave) {
          errores.push(`${prefijo}: la dependencia seleccionada no es válida.`);
        } else if (this.filtroConCiclo(filtro)) {
          errores.push(`${prefijo}: la dependencia forma un ciclo.`);
        }
      }
    });

    return errores;
  }

  private filtroConCiclo(filtro: ModuloFiltroBorrador): boolean {
    const visitados = new Set<string>();
    let actual: ModuloFiltroBorrador | undefined = filtro;

    while (actual?.dependerDeClave) {
      if (visitados.has(actual.clave)) return true;
      visitados.add(actual.clave);
      actual = this.draft.filtros.find(
        (item) => item.clave === actual?.dependerDeClave
      );
    }

    return false;
  }

  // ── Utilidades de plantilla ───────────────────────────────────────────────

  iconosDisponibles(): UiIconoPermitido[] {
    return this.iconos().filter(
      (icono) => icono.activo || icono.nombre === this.draft.menu.icono
    );
  }

  permisosDisponibles(): UiPermisoAdmin[] {
    return this.permisos().filter((permiso) => permiso.activo);
  }

  nombrePermiso(id: string | null): string {
    if (!id) return 'Sin permiso';
    return this.permisos().find((permiso) => permiso.id === id)?.codigo ?? 'Permiso desconocido';
  }
}
