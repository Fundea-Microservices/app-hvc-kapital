import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CustomIconComponent } from '../../../../shared/components/custom-icon/custom-icon.component';
import { UiAccion } from '../../../dynamic-ui/models/dynamic-ui.models';
import {
  AMBITOS_BOTON_UI,
  FUENTES_FILTRO_UI,
  LAYOUTS_PANTALLA_UI,
  METODOS_HTTP_UI,
  OPERADORES_FILTRO_UI,
  ORIGENES_COLUMNA_UI,
  TIPOS_ACCION_UI,
  TIPOS_CONTROL_UI,
  TIPOS_DATO_UI,
  TIPOS_PANTALLA_UI,
  UiIconoPermitido,
  UiMenuAdmin,
  UiPermisoAdmin,
  VARIANTES_BOTON_UI,
  ALINEACIONES_UI,
} from '../../models/ui-builder.models';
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

const CODIGO_REGEX = /^[A-Za-z0-9_]+$/;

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
  imports: [FormsModule, CustomIconComponent],
  templateUrl: './modulo-wizard.html',
  changeDetection: ChangeDetectionStrategy.Default,
})
export class ModuloWizardComponent {
  /** Borrador con el que se reinicia el asistente. */
  inicial = input<ModuloBorrador | null>(null);
  /** Cambia cuando la página quiere reiniciar el asistente. */
  resetKey = input<string>('');
  menus = input<UiMenuAdmin[]>([]);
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
  readonly tiposControl = TIPOS_CONTROL_UI;
  readonly operadores = OPERADORES_FILTRO_UI;
  readonly fuentes = FUENTES_FILTRO_UI;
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
    const icono = this.draft.menu.icono.trim().toLowerCase();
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
      permisoId: null,
      orden: this.draft.cuerpos.length + 1,
      esPredeterminado: this.draft.cuerpos.length === 0,
      visible: true,
      activo: true,
      columnas: [],
    };

    this.draft.cuerpos.push(cuerpo);
    this.tocar();
  }

  quitarCuerpo(indice: number): void {
    this.draft.cuerpos.splice(indice, 1);
    if (!this.draft.cuerpos.some((cuerpo) => cuerpo.esPredeterminado)) {
      const primero = this.draft.cuerpos[0];
      if (primero) primero.esPredeterminado = true;
    }
    this.tocar();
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
    cuerpo.columnas.splice(indice, 1);
    this.tocar();
  }

  // ── Acciones y botones (paso 4) ───────────────────────────────────────────

  get accionesSeleccionables(): Array<{ valor: string; etiqueta: string }> {
    const existentes = this.acciones().map((accion) => ({
      valor: `id:${accion.id}`,
      etiqueta: `${accion.codigo} (existente)`,
    }));

    const nuevas = this.draft.acciones.map((accion) => ({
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
      activo: true,
    };

    this.draft.acciones.push(accion);
    this.tocar();
  }

  quitarAccion(indice: number): void {
    const accion = this.draft.acciones[indice];
    if (!accion) return;

    for (const boton of this.draft.botones) {
      if (boton.accionClave === accion.clave) boton.accionClave = null;
    }

    this.draft.acciones.splice(indice, 1);
    this.tocar();
  }

  agregarBoton(): void {
    const boton: ModuloBotonBorrador = {
      clave: nuevaClave('boton'),
      codigo: '',
      etiqueta: '',
      icono: '',
      variante: 'PRIMARY',
      ambito: 'CABECERA',
      orden: this.draft.botones.length + 1,
      accionId: null,
      accionClave: this.draft.acciones[0]?.clave ?? null,
      permisoId: null,
      tooltip: '',
      soloEscritorio: false,
      visible: true,
      activo: true,
    };

    this.draft.botones.push(boton);
    this.tocar();
  }

  quitarBoton(indice: number): void {
    this.draft.botones.splice(indice, 1);
    this.tocar();
  }

  // ── Filtros (paso 5) ──────────────────────────────────────────────────────

  agregarFiltro(): void {
    const filtro: ModuloFiltroBorrador = {
      clave: nuevaClave('filtro'),
      codigo: '',
      etiqueta: '',
      tipoControl: 'TEXTO',
      campoQuery: '',
      operador: 'LIKE',
      orden: this.draft.filtros.length + 1,
      anchoPx: null,
      placeholder: '',
      fuenteTipo: 'MODULO',
      fuenteRef: '',
      fuenteValorCampo: '',
      fuenteTextoCampo: '',
      valorPorDefecto: '',
      dependerDeClave: '',
      limpiarSiNoCoincide: true,
      visible: true,
      activo: true,
    };

    this.draft.filtros.push(filtro);
    this.tocar();
  }

  quitarFiltro(indice: number): void {
    const filtro = this.draft.filtros[indice];
    if (filtro) {
      for (const otro of this.draft.filtros) {
        if (otro.dependerDeClave === filtro.clave) otro.dependerDeClave = '';
      }
    }

    this.draft.filtros.splice(indice, 1);
    this.tocar();
  }

  /** Filtros que pueden ser padre de `filtro`. */
  filtrosPadre(filtro: ModuloFiltroBorrador): ModuloFiltroBorrador[] {
    return this.draft.filtros.filter((otro) => otro.clave !== filtro.clave);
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
    if (menu.parentMenuId && menu.parentMenuId === menu.menuId) {
      errores.push('Un menú no puede ser su propio padre.');
    }

    return errores;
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
        }
      }
    });

    return errores;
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
