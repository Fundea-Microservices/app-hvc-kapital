import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../../services/auth/auth.service';
import { AutorizacionService } from '../../../services/auth/autorizacion.service';
import { PermisoService } from '../../../services/auth/permiso.service';
import { ModalAutorizacionComponent } from '../../auth/components/modal-autorizacion/modal-autorizacion';
import {
  UiAccion,
  UiBoton,
  UiBreadcrumbItem,
  UiColumna,
  UiConfigResuelta,
  UiCuerpo,
  UiFiltro,
  UiMenu,
} from '../dynamic-ui/models/dynamic-ui.models';
import { DynamicUiService } from '../dynamic-ui/services/dynamic-ui.service';
import { BuilderTreeComponent } from './components/builder-tree/builder-tree';
import { BuilderPreviewComponent } from './components/builder-preview/builder-preview';
import { ModuloWizardComponent, PasoSolicitudGuardado } from './components/modulo-wizard/modulo-wizard';
import { IconosEditorComponent } from './components/iconos-editor/iconos-editor';
import { BitacoraPanelComponent } from './components/bitacora-panel/bitacora-panel';
import {
  PERMISOS_BUILDER,
  RUTA_ADMIN,
  SolicitudEliminacion,
  SolicitudGuardado,
  UiBitacoraRegistro,
  UiCuerpoAdmin,
  UiIconoPermitido,
  UiMenuAdmin,
  UiPantallaAdmin,
  UiPermisoAdmin,
} from './models/ui-builder.models';
import {
  crearModuloVacio,
  ModuloBorrador,
  moduloAPayload,
  moduloDesdeEntidades,
} from './models/modulo-borrador.models';
import { RUTA_MODULOS, UiBuilderService } from './services/ui-builder.service';

/**
 * Constructor de módulos y menús dinámicos.
 *
 * Implementa el asistente de 5 pasos con borrador en memoria: menú, pantalla,
 * cuerpo/columnas, botones/acciones y filtros. Solo persiste al pulsar
 * "Guardar módulo" contra `POST/PUT /v1/ui/admin/modulos`; la vista previa se
 * alimenta del borrador. Íconos y bitácora viven en modales.
 *
 * Ruta: `/dashboard/config/ui-builder` (AccessGuard + UI_CONFIG_LEER).
 */
@Component({
  selector: 'app-ui-builder-page',
  standalone: true,
  imports: [
    BuilderTreeComponent,
    BuilderPreviewComponent,
    ModuloWizardComponent,
    IconosEditorComponent,
    BitacoraPanelComponent,
    ModalAutorizacionComponent,
  ],
  templateUrl: './ui-builder-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class UiBuilderPageComponent implements OnInit {
  private readonly servicio = inject(UiBuilderService);
  private readonly dynamicUi = inject(DynamicUiService);

  readonly autorizacion = inject(AutorizacionService);

  private readonly permisoService = inject(PermisoService);
  private readonly authService = inject(AuthService);
  private readonly toastr = inject(ToastrService);

  // ── Catálogos ─────────────────────────────────────────────────────────────
  pantallas = signal<UiPantallaAdmin[]>([]);
  menus = signal<UiMenuAdmin[]>([]);
  acciones = signal<UiAccion[]>([]);
  iconos = signal<UiIconoPermitido[]>([]);
  permisos = signal<UiPermisoAdmin[]>([]);
  bitacora = signal<UiBitacoraRegistro[]>([]);

  // ── Selección y secciones cargadas ────────────────────────────────────────
  pantallaId = signal<string | null>(null);
  botones = signal<UiBoton[]>([]);
  filtros = signal<UiFiltro[]>([]);
  cuerpos = signal<UiCuerpoAdmin[]>([]);

  // ── Asistente ─────────────────────────────────────────────────────────────
  borradorInicial = signal<ModuloBorrador | null>(null);
  borradorPreview = signal<ModuloBorrador | null>(null);
  resetKey = signal('');
  private resetSeq = 0;

  // ── Estado de la página ───────────────────────────────────────────────────
  ocupado = signal(false);
  cargando = signal(false);
  busquedaBitacora = signal('');
  modalIconos = signal(false);
  modalBitacora = signal(false);

  // ── Vista previa ──────────────────────────────────────────────────────────
  previewAbierta = signal(true);
  simularPermisos = signal(false);
  permisosOcultos = signal<Set<string>>(new Set());

  // ── Permisos del usuario ──────────────────────────────────────────────────
  readonly codigosUsuario = signal<string[]>([]);
  readonly esAdmin = computed(() => this.authService.getUserStorage()?.rol?.esAdmin === true);

  readonly puedeLeer = computed(
    () => this.esAdmin() || this.codigosUsuario().includes(PERMISOS_BUILDER.leer)
  );
  readonly puedeCrear = computed(
    () => this.esAdmin() || this.codigosUsuario().includes(PERMISOS_BUILDER.crear)
  );
  readonly puedeEditar = computed(
    () => this.esAdmin() || this.codigosUsuario().includes(PERMISOS_BUILDER.editar)
  );
  readonly puedeEliminar = computed(
    () => this.esAdmin() || this.codigosUsuario().includes(PERMISOS_BUILDER.eliminar)
  );

  readonly pantallaSeleccionada = computed<UiPantallaAdmin | null>(() => {
    const id = this.pantallaId();
    return id ? this.pantallas().find((pantalla) => pantalla.id === id) ?? null : null;
  });

  /** Configuración que alimenta la vista previa, con el borrador aplicado. */
  readonly configPreview = computed<UiConfigResuelta | null>(() => {
    const draft = this.borradorPreview();
    if (!draft) return null;

    const menu = this.menuDeBorrador(draft);
    const acciones = this.accionesDeBorrador(draft);
    const ocultos = this.permisosOcultos();
    const simular = this.simularPermisos();

    const codigoDe = (permisoId: string | null): string | null =>
      permisoId
        ? this.permisos().find((permiso) => permiso.id === permisoId)?.codigo ?? null
        : null;

    const permitido = (permisoId: string | null): boolean => {
      if (!simular || !permisoId) return true;
      const codigo = codigoDe(permisoId);
      return codigo ? !ocultos.has(codigo) : true;
    };

    const botones: UiBoton[] = draft.botones
      .map((boton) => ({
        id: boton.id ?? `borrador:${boton.clave}`,
        pantallaId: this.pantallaId() ?? 'borrador',
        cuerpoId: boton.cuerpoId ?? null,
        codigo: boton.codigo,
        etiqueta: boton.etiqueta,
        icono: boton.icono || null,
        variante: boton.variante,
        ambito: boton.ambito,
        orden: boton.orden,
        accionId:
          boton.accionId ?? (boton.accionClave ? `borrador:${boton.accionClave}` : ''),
        permisoId: boton.permisoId,
        tooltip: boton.tooltip || null,
        visibleSiCampo: boton.visibleSiCampo.trim() || null,
        visibleSiOperador: (boton.visibleSiOperador || null) as UiBoton['visibleSiOperador'],
        visibleSiValor: boton.visibleSiValor.trim() || null,
        soloEscritorio: boton.soloEscritorio,
        visible: boton.visible,
        activo: boton.activo,
      }))
      .filter((boton) => boton.visible && boton.activo && permitido(boton.permisoId))
      .sort((a, b) => a.orden - b.orden);

    const filtros: UiFiltro[] = draft.filtros
      .map((filtro) => ({
        id: filtro.id ?? `borrador:${filtro.clave}`,
        pantallaId: this.pantallaId() ?? 'borrador',
        cuerpoId: filtro.cuerpoId ?? null,
        codigo: filtro.codigo,
        etiqueta: filtro.etiqueta,
        tipoControl: filtro.tipoControl,
        campoQuery: filtro.campoQuery,
        operador: filtro.operador,
        orden: filtro.orden,
        anchoPx: filtro.anchoPx,
        placeholder: filtro.placeholder || null,
        fuenteTipo: filtro.fuenteTipo,
        fuenteRef: filtro.fuenteRef || null,
        fuenteValorCampo: filtro.fuenteValorCampo || null,
        fuenteTextoCampo: filtro.fuenteTextoCampo || null,
        valorPorDefecto: filtro.valorPorDefecto || null,
        dependerDeFiltroId: this.filtroIdDeClave(draft, filtro.dependerDeClave),
        limpiarSiNoCoincide: filtro.limpiarSiNoCoincide,
        visible: filtro.visible,
        activo: filtro.activo,
      }))
      .filter((filtro) => filtro.visible && filtro.activo)
      .sort((a, b) => a.orden - b.orden);

    const cuerpos: UiCuerpo[] = draft.cuerpos
      .map((cuerpo) => ({
        id: cuerpo.id ?? `borrador:${cuerpo.clave}`,
        pantallaId: this.pantallaId() ?? 'borrador',
        codigo: cuerpo.codigo,
        titulo: cuerpo.titulo || null,
        tipo: cuerpo.tipo,
        componenteCodigo: cuerpo.componenteCodigo || null,
        endpointDatos: cuerpo.endpointDatos || null,
        metodoDatos: (cuerpo.metodoDatos || null) as UiCuerpo['metodoDatos'],
        paginado: cuerpo.paginado,
        campoIdFila: cuerpo.campoIdFila || null,
        campoTotal: cuerpo.campoTotal || null,
        ordenPorDefecto: cuerpo.ordenPorDefecto || null,
        paramsFijosJson: cuerpo.paramsFijosJson.trim() || null,
        permisoId: cuerpo.permisoId,
        orden: cuerpo.orden,
        esPredeterminado: cuerpo.esPredeterminado,
        visible: cuerpo.visible,
        activo: cuerpo.activo,
        columnas: cuerpo.columnas
          .map(
            (columna): UiColumna => ({
              id: columna.id ?? `borrador:${columna.clave}`,
              cuerpoId: cuerpo.id ?? `borrador:${cuerpo.clave}`,
              codigo: columna.codigo,
              etiqueta: columna.etiqueta,
              origen: columna.origen,
              campoCodigo: columna.campoCodigo || null,
              lookupRef: columna.lookupRef || null,
              tipoDato: columna.tipoDato,
              alineacion: columna.alineacion,
              anchoPx: columna.anchoPx,
              formateadorCodigo: null,
              visible: columna.visible,
              permisoId: columna.permisoId,
              orden: columna.orden,
              activo: columna.activo,
            })
          )
          .filter((columna) => columna.visible && columna.activo && permitido(columna.permisoId))
          .sort((a, b) => a.orden - b.orden),
      }))
      .filter((cuerpo) => cuerpo.visible && cuerpo.activo && permitido(cuerpo.permisoId))
      .sort((a, b) => a.orden - b.orden);

    return {
      version: 0,
      actualizadoEn: null,
      pantalla: {
        ...draft.pantalla,
        id: this.pantallaId() ?? 'borrador',
        version: draft.pantalla.version,
      },
      menu,
      breadcrumb: this.breadcrumbDeBorrador(draft),
      acciones,
      botones,
      filtros,
      cuerpos,
    };
  });

  readonly permisosDisponibles = computed<Array<{ codigo: string; visible: boolean }>>(() => {
    const draft = this.borradorPreview();
    if (!draft) return [];

    const codigos = new Set<string>();
    const agregar = (permisoId: string | null): void => {
      const codigo = permisoId
        ? this.permisos().find((permiso) => permiso.id === permisoId)?.codigo
        : null;
      if (codigo) codigos.add(codigo);
    };

    for (const boton of draft.botones) agregar(boton.permisoId);
    for (const cuerpo of draft.cuerpos) {
      agregar(cuerpo.permisoId);
      for (const columna of cuerpo.columnas) agregar(columna.permisoId);
    }

    return [...codigos]
      .sort()
      .map((codigo) => ({ codigo, visible: !this.permisosOcultos().has(codigo) }));
  });

  // ── Ciclo de vida ─────────────────────────────────────────────────────────

  async ngOnInit(): Promise<void> {
    await this.cargarPermisosUsuario();

    if (!this.puedeLeer()) {
      return;
    }

    this.cargando.set(true);

    try {
      await Promise.all([
        this.cargarPantallas(),
        this.cargarMenus(),
        this.cargarAcciones(),
        this.cargarIconos(),
        this.cargarPermisos(),
        this.cargarBitacora(),
      ]);
    } finally {
      this.cargando.set(false);
    }

    const primera = this.pantallas()[0];
    if (primera) await this.seleccionarPantalla(primera.id);
    else this.nuevaPantalla();
  }

  // ── Cargas ────────────────────────────────────────────────────────────────

  private async cargarPermisosUsuario(): Promise<void> {
    if (this.esAdmin()) return;

    const datos = await this.permisoService.getMisPermisos();
    this.codigosUsuario.set(datos?.permisos ?? []);
  }

  private async cargarPantallas(): Promise<void> {
    try {
      const { data } = await this.servicio.listar<UiPantallaAdmin>('pantallas');
      this.pantallas.set(
        [...data].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.codigo.localeCompare(b.codigo))
      );
    } catch (error) {
      this.mostrarError(error, 'No fue posible listar las pantallas.');
    }
  }

  private async cargarMenus(): Promise<void> {
    try {
      this.menus.set(await this.servicio.listarMenus());
    } catch (error) {
      this.mostrarError(error, 'No fue posible listar los menús.');
    }
  }

  private async cargarAcciones(): Promise<void> {
    try {
      const { data } = await this.servicio.listar<UiAccion>('acciones');
      this.acciones.set([...data].sort((a, b) => a.codigo.localeCompare(b.codigo)));
    } catch (error) {
      this.mostrarError(error, 'No fue posible listar las acciones.');
    }
  }

  private async cargarIconos(): Promise<void> {
    try {
      const iconos = await this.servicio.listarIconos();
      this.iconos.set([...iconos].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    } catch (error) {
      this.mostrarError(error, 'No fue posible listar los íconos.');
    }
  }

  private async cargarPermisos(): Promise<void> {
    try {
      this.permisos.set(await this.servicio.listarPermisos());
    } catch (error) {
      this.mostrarError(error, 'No fue posible listar los permisos.');
    }
  }

  private async cargarBitacora(): Promise<void> {
    try {
      this.bitacora.set(
        await this.servicio.listarBitacora({ busqueda: this.busquedaBitacora() || undefined })
      );
    } catch (error) {
      this.mostrarError(error, 'No fue posible leer la bitácora.');
    }
  }

  private async cargarSecciones(): Promise<void> {
    const pantallaId = this.pantallaId();
    if (!pantallaId) {
      this.botones.set([]);
      this.filtros.set([]);
      this.cuerpos.set([]);
      return;
    }

    try {
      const [botones, filtros, cuerpos] = await Promise.all([
        this.servicio.listar<UiBoton>('botones', { pantallaId, todos: true }),
        this.servicio.listar<UiFiltro>('filtros', { pantallaId, todos: true }),
        this.servicio.listar<UiCuerpoAdmin>('cuerpos', { pantallaId, todos: true }),
      ]);

      const conColumnas = await Promise.all(
        cuerpos.data.map(async (cuerpo) => {
          try {
            const { data } = await this.servicio.listar<UiColumna>('columnas', {
              cuerpoId: cuerpo.id,
              todos: true,
            });
            return { ...cuerpo, columnas: data };
          } catch {
            return { ...cuerpo, columnas: [] };
          }
        })
      );

      this.botones.set(botones.data);
      this.filtros.set(filtros.data);
      this.cuerpos.set(conColumnas);
    } catch (error) {
      this.mostrarError(error, 'No fue posible cargar la configuración de la pantalla.');
    }
  }

  // ── Selección y borrador ──────────────────────────────────────────────────

  async seleccionarPantalla(id: string): Promise<void> {
    this.pantallaId.set(id);
    await this.cargarSecciones();

    const pantalla = this.pantallas().find((item) => item.id === id);
    if (!pantalla) return;

    const menu = this.menus().find((item) => item.id === pantalla.menuId) ?? null;
    this.iniciarBorrador(
      moduloDesdeEntidades(
        pantalla,
        menu,
        this.botones(),
        this.filtros(),
        this.cuerpos(),
        this.acciones()
      )
    );
  }

  nuevaPantalla(): void {
    this.pantallaId.set(null);
    this.botones.set([]);
    this.filtros.set([]);
    this.cuerpos.set([]);
    this.iniciarBorrador(crearModuloVacio());
  }

  editarMenuDesdeArbol(menuId: string): void {
    const existente = this.pantallas().find((pantalla) => pantalla.menuId === menuId);
    if (existente) {
      void this.seleccionarPantalla(existente.id);
      return;
    }

    const menu = this.menus().find((item) => item.id === menuId);
    if (!menu) return;

    const draft = crearModuloVacio();
    draft.menu = {
      modo: 'EXISTENTE',
      menuId: menu.id,
      label: menu.label,
      descripcion: menu.descripcion ?? '',
      pathWeb: menu.pathWeb ?? '',
      pathApp: menu.pathApp ?? '',
      icono: menu.icono,
      color: menu.color ?? 'black',
      principal: menu.principal,
      parentMenuId: menu.parentMenuId ?? null,
      orden: menu.orden ?? 0,
      activo: menu.activo,
    };

    this.pantallaId.set(null);
    this.botones.set([]);
    this.filtros.set([]);
    this.cuerpos.set([]);
    this.iniciarBorrador(draft);
  }

  private iniciarBorrador(draft: ModuloBorrador): void {
    this.resetSeq += 1;
    this.borradorInicial.set(draft);
    this.borradorPreview.set(structuredClone(draft));
    this.resetKey.set(`borrador:${this.resetSeq}`);
  }

  alCambiarBorrador(draft: ModuloBorrador): void {
    this.borradorPreview.set(draft);
  }

  // ── Guardado del módulo ───────────────────────────────────────────────────

  async alGuardarModulo(evento: PasoSolicitudGuardado): Promise<void> {
    if (this.ocupado()) return;

    const esEdicion = !!this.pantallaId();
    const autorizado = esEdicion ? this.puedeEditar() : this.puedeCrear();

    if (!autorizado) {
      this.toastr.warning(
        esEdicion
          ? 'Su usuario no tiene permiso para editar módulos.'
          : 'Su usuario no tiene permiso para crear módulos.',
        'Sin permisos'
      );
      return;
    }
    const payload = moduloAPayload(evento.borrador);
    const codigo = evento.borrador.pantalla.codigo.trim().toUpperCase();

    this.ocupado.set(true);

    try {
      const resultado = esEdicion
        ? await this.servicio.actualizarModulo(this.pantallaId() as string, payload)
        : await this.servicio.crearModulo(payload);

      this.toastr.success(
        esEdicion ? 'Módulo actualizado correctamente.' : 'Módulo creado correctamente.',
        'Éxito'
      );
      this.dynamicUi.invalidarCache();
      await this.authService.refrescarAccesosActuales();
      await this.refrescarCatalogos();
      await this.seleccionarPantalla(resultado.data.pantalla.id);
    } catch (error: unknown) {
      const manejado = this.autorizacion.handleError428(error, {
        endpoint: RUTA_MODULOS,
        metodoHttp: esEdicion ? 'PUT' : 'POST',
        body: payload,
        params: esEdicion ? { pantallaId: this.pantallaId() as string } : undefined,
        onSuccess: () => {
          this.dynamicUi.invalidarCache();
          void this.authService.refrescarAccesosActuales();
          void this.recargarPorCodigo(codigo);
        },
      });

      if (!manejado) {
        this.mostrarError(error, 'No fue posible guardar el módulo.');
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  async alEliminarModulo(eliminarMenu: boolean): Promise<void> {
    const pantallaId = this.pantallaId();
    if (!pantallaId || this.ocupado()) return;

    if (!this.puedeEliminar()) {
      this.toastr.warning('Su usuario no tiene permiso para eliminar módulos.', 'Sin permisos');
      return;
    }

    this.ocupado.set(true);

    try {
      await this.servicio.eliminarModulo(pantallaId, eliminarMenu);
      this.toastr.success('Módulo eliminado.', 'Éxito');
      this.dynamicUi.invalidarCache();
      await this.authService.refrescarAccesosActuales();
      await this.refrescarCatalogos();
      this.nuevaPantalla();
    } catch (error: unknown) {
      const manejado = this.autorizacion.handleError428(error, {
        endpoint: RUTA_MODULOS,
        metodoHttp: 'DELETE',
        params: { pantallaId },
        onSuccess: () => {
          this.dynamicUi.invalidarCache();
          void this.authService.refrescarAccesosActuales();
          void this.refrescarYLimpiar();
        },
      });

      if (!manejado) {
        this.mostrarError(error, 'No fue posible eliminar el módulo.');
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  private async recargarPorCodigo(codigo: string): Promise<void> {
    await this.refrescarCatalogos();
    const pantalla = this.pantallas().find((item) => item.codigo === codigo);
    if (pantalla) await this.seleccionarPantalla(pantalla.id);
    else this.nuevaPantalla();
  }

  private async refrescarYLimpiar(): Promise<void> {
    await this.refrescarCatalogos();
    this.nuevaPantalla();
  }

  private async refrescarCatalogos(): Promise<void> {
    await Promise.all([
      this.cargarPantallas(),
      this.cargarMenus(),
      this.cargarAcciones(),
      this.cargarIconos(),
      this.cargarPermisos(),
    ]);
  }

  // ── Escrituras de apoyo (íconos) ──────────────────────────────────────────

  async alGuardar(solicitud: SolicitudGuardado): Promise<void> {
    if (this.ocupado() || solicitud.recurso !== 'iconos') return;

    this.ocupado.set(true);

    try {
      if (solicitud.id) {
        await this.servicio.actualizar('iconos', solicitud.id, solicitud.dto);
      } else {
        await this.servicio.crear('iconos', solicitud.dto);
      }

      this.toastr.success('Ícono guardado correctamente.', 'Éxito');
      await this.cargarIconos();
    } catch (error: unknown) {
      const manejado = this.autorizacion.handleError428(error, {
        endpoint: RUTA_ADMIN.iconos,
        metodoHttp: solicitud.id ? 'PATCH' : 'POST',
        body: solicitud.dto,
        params: solicitud.id ? { nombre: solicitud.id } : undefined,
        onSuccess: () => void this.cargarIconos(),
      });

      if (!manejado) {
        this.mostrarError(error, 'No fue posible guardar el ícono.');
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  async alEliminar(solicitud: SolicitudEliminacion): Promise<void> {
    if (this.ocupado() || solicitud.recurso !== 'iconos') return;

    this.ocupado.set(true);

    try {
      await this.servicio.eliminar('iconos', solicitud.id);
      this.toastr.success('Ícono eliminado.', 'Éxito');
      await this.cargarIconos();
    } catch (error: unknown) {
      const manejado = this.autorizacion.handleError428(error, {
        endpoint: RUTA_ADMIN.iconos,
        metodoHttp: 'DELETE',
        params: { nombre: solicitud.id },
        onSuccess: () => void this.cargarIconos(),
      });

      if (!manejado) {
        this.mostrarError(error, 'No fue posible eliminar el ícono.');
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  // ── Modales y vista previa ────────────────────────────────────────────────

  abrirIconos(): void {
    this.modalIconos.set(true);
  }

  abrirBitacora(): void {
    this.modalBitacora.set(true);
  }

  cerrarModales(): void {
    this.modalIconos.set(false);
    this.modalBitacora.set(false);
  }

  alternarPreview(): void {
    this.previewAbierta.update((abierta) => !abierta);
  }

  alternarSimulacion(): void {
    this.simularPermisos.update((valor) => !valor);
    this.permisosOcultos.set(new Set());
  }

  alternarPermiso(codigo: string): void {
    this.permisosOcultos.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(codigo)) siguiente.delete(codigo);
      else siguiente.add(codigo);
      return siguiente;
    });
  }

  buscarBitacora(termino: string): void {
    this.busquedaBitacora.set(termino);
    void this.cargarBitacora();
  }

  recargarTodo(): void {
    void this.refrescar();
  }

  private async refrescar(): Promise<void> {
    this.cargando.set(true);
    this.dynamicUi.invalidarCache();

    try {
      await this.refrescarCatalogos();
      await this.cargarBitacora();

      const actual = this.pantallaId();
      if (actual) await this.seleccionarPantalla(actual);
    } finally {
      this.cargando.set(false);
    }
  }

  // ── Utilidades de la vista previa ─────────────────────────────────────────

  private menuDeBorrador(draft: ModuloBorrador): UiMenu | null {
    if (draft.menu.modo === 'EXISTENTE') {
      const actual = this.menus().find((menu) => menu.id === draft.menu.menuId);
      if (!actual) return null;

      return {
        id: actual.id,
        label: actual.label,
        pathWeb: actual.pathWeb,
        icono: actual.icono,
        parentMenuId: actual.parentMenuId,
      };
    }

    return {
      id: draft.menu.menuId ?? 'borrador-menu',
      label: draft.menu.label || 'Menú sin título',
      pathWeb: draft.menu.pathWeb || null,
      icono: draft.menu.icono || 'layout-dashboard',
      parentMenuId: draft.menu.parentMenuId,
    };
  }

  private accionesDeBorrador(draft: ModuloBorrador): UiAccion[] {
    const usadasId = new Set(
      draft.botones
        .map((boton) => boton.accionId)
        .filter((id): id is string => typeof id === 'string' && !!id)
    );
    const usadasClave = new Set(
      draft.botones
        .map((boton) => boton.accionClave)
        .filter((clave): clave is string => typeof clave === 'string' && !!clave)
    );

    const resultado: UiAccion[] = [];

    for (const accion of draft.acciones) {
      const usada = accion.id
        ? usadasId.has(accion.id)
        : usadasClave.has(accion.clave);
      if (!usada) continue;

      resultado.push({
        id: accion.id ?? `borrador:${accion.clave}`,
        codigo: accion.codigo || accion.clave,
        descripcion: accion.descripcion || null,
        tipo: accion.tipo,
        ejecucion: accion.ejecucion,
        manejadorCodigo: accion.manejadorCodigo || null,
        endpoint: accion.endpoint || null,
        metodoHttp: (accion.metodoHttp || null) as UiAccion['metodoHttp'],
        parametrosJson: accion.parametrosJson.trim() || null,
        requiereConfirmacion: accion.requiereConfirmacion,
        confirmacionTitulo: accion.confirmacionTitulo.trim() || null,
        confirmacionTexto: accion.confirmacionTexto.trim() || null,
        activo: accion.activo,
      });
    }

    // Acciones existentes referenciadas por id que no están en el borrador.
    const yaIncluidas = new Set(
      draft.acciones
        .map((accion) => accion.id)
        .filter((id): id is string => !!id)
    );
    for (const accion of this.acciones()) {
      if (usadasId.has(accion.id) && !yaIncluidas.has(accion.id)) {
        resultado.push(accion);
      }
    }

    return resultado;
  }

  private filtroIdDeClave(draft: ModuloBorrador, clave: string): string | null {
    if (!clave) return null;
    const filtro = draft.filtros.find((item) => item.clave === clave);
    return filtro ? filtro.id ?? `borrador:${filtro.clave}` : null;
  }

  private breadcrumbDeBorrador(draft: ModuloBorrador): UiBreadcrumbItem[] {
    if (draft.menu.modo === 'EXISTENTE') {
      const actual = this.menus().find((menu) => menu.id === draft.menu.menuId);
      return actual ? this.breadcrumbDe(actual) : [];
    }

    const cadena: UiBreadcrumbItem[] = [];
    let padreId = draft.menu.parentMenuId;
    let profundidad = 0;

    while (padreId && profundidad < 50) {
      const padre = this.menus().find((menu) => menu.id === padreId);
      if (!padre) break;

      cadena.unshift({
        id: padre.id,
        label: padre.label,
        pathWeb: padre.pathWeb,
        icono: padre.icono,
        orden: padre.orden ?? 0,
      });

      padreId = padre.parentMenuId;
      profundidad += 1;
    }

    cadena.push({
      id: 'borrador-menu',
      label: draft.menu.label || 'Menú sin título',
      pathWeb: draft.menu.pathWeb || null,
      icono: draft.menu.icono || 'layout-dashboard',
      orden: draft.menu.orden,
    });

    return cadena;
  }

  /** Cadena raíz → hoja del menú, usando `parentMenuId`. */
  private breadcrumbDe(menu: UiMenuAdmin): UiBreadcrumbItem[] {
    const cadena: UiMenuAdmin[] = [menu];
    let actual: UiMenuAdmin | undefined = menu;
    let profundidad = 0;

    while (actual?.parentMenuId && profundidad < 50) {
      actual = this.menus().find((item) => item.id === actual?.parentMenuId);
      if (!actual || cadena.some((item) => item.id === actual?.id)) break;
      cadena.push(actual);
      profundidad += 1;
    }

    return cadena.reverse().map((item) => ({
      id: item.id,
      label: item.label,
      pathWeb: item.pathWeb,
      icono: item.icono,
      orden: item.orden ?? 0,
    }));
  }

  private mostrarError(error: unknown, respaldo: string): void {
    const bruto = (error as { error?: { message?: string | string[] } })?.error?.message;
    const mensaje = Array.isArray(bruto) ? bruto.join('\n') : bruto;
    const propio = error instanceof Error ? error.message : null;

    this.toastr.error(mensaje || propio || respaldo, 'Error');
  }
}
