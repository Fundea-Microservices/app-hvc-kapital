// ============================================================================
// BORRADOR DEL ASISTENTE DE 5 PASOS
// El asistente mantiene el módulo completo en memoria y solo lo persiste al
// pulsar "Guardar módulo" contra POST/PUT /v1/ui/admin/modulos.
// ============================================================================

import {
  UiAccion,
  UiBoton,
  UiColumna,
  UiCuerpo,
  UiFiltro,
} from '../../dynamic-ui/models/dynamic-ui.models';
import {
  BORRADOR_PANTALLA,
  UiCuerpoAdmin,
  UiMenuAdmin,
  UiPantallaAdmin,
} from './ui-builder.models';

/** Cómo se resuelve el menú del módulo. */
export type ModoMenuModulo = 'CREAR' | 'EXISTENTE' | 'EDITAR';

export interface ModuloMenuBorrador {
  modo: ModoMenuModulo;
  /** Menú vinculado (EXISTENTE/EDITAR). */
  menuId: string | null;
  label: string;
  descripcion: string;
  pathWeb: string;
  pathApp: string;
  icono: string;
  color: string;
  principal: boolean;
  parentMenuId: string | null;
  orden: number;
  activo: boolean;
}

export interface ModuloAccionBorrador {
  /** Clave temporal única dentro del payload. */
  clave: string;
  /** Id real si la acción ya existía en el backend. */
  id?: string;
  codigo: string;
  descripcion: string;
  tipo: UiAccion['tipo'];
  ejecucion: UiAccion['ejecucion'];
  manejadorCodigo: string;
  endpoint: string;
  metodoHttp: string;
  parametrosJson: string;
  requiereConfirmacion: boolean;
  confirmacionTitulo: string;
  confirmacionTexto: string;
  activo: boolean;
}

export interface ModuloBotonBorrador {
  clave: string;
  id?: string;
  /** Cuerpo/pestaña del botón. Null = global. */
  cuerpoId: string | null;
  codigo: string;
  etiqueta: string;
  icono: string;
  variante: UiBoton['variante'];
  ambito: UiBoton['ambito'];
  orden: number;
  /** Acción existente (UUID). */
  accionId: string | null;
  /** Acción nueva definida en este borrador. */
  accionClave: string | null;
  permisoId: string | null;
  tooltip: string;
  visibleSiCampo: string;
  visibleSiOperador: string;
  visibleSiValor: string;
  soloEscritorio: boolean;
  visible: boolean;
  activo: boolean;
}

export interface ModuloColumnaBorrador {
  clave: string;
  id?: string;
  codigo: string;
  etiqueta: string;
  origen: UiColumna['origen'];
  campoCodigo: string;
  lookupRef: string;
  tipoDato: UiColumna['tipoDato'];
  alineacion: UiColumna['alineacion'];
  anchoPx: number | null;
  permisoId: string | null;
  orden: number;
  visible: boolean;
  activo: boolean;
}

export interface ModuloCuerpoBorrador {
  clave: string;
  id?: string;
  codigo: string;
  titulo: string;
  tipo: UiCuerpo['tipo'];
  componenteCodigo: string;
  endpointDatos: string;
  metodoDatos: string;
  paginado: boolean;
  campoIdFila: string;
  campoTotal: string;
  ordenPorDefecto: string;
  paramsFijosJson: string;
  permisoId: string | null;
  orden: number;
  esPredeterminado: boolean;
  visible: boolean;
  activo: boolean;
  columnas: ModuloColumnaBorrador[];
}

export interface ModuloFiltroBorrador {
  clave: string;
  id?: string;
  /** Cuerpo/pestaña del filtro. Null = global. */
  cuerpoId: string | null;
  codigo: string;
  etiqueta: string;
  tipoControl: UiFiltro['tipoControl'];
  campoQuery: string;
  operador: UiFiltro['operador'];
  orden: number;
  anchoPx: number | null;
  placeholder: string;
  fuenteTipo: UiFiltro['fuenteTipo'];
  fuenteRef: string;
  fuenteValorCampo: string;
  fuenteTextoCampo: string;
  valorPorDefecto: string;
  /** Clave de otro filtro del borrador. */
  dependerDeClave: string;
  limpiarSiNoCoincide: boolean;
  visible: boolean;
  activo: boolean;
}

export interface ModuloBorrador {
  menu: ModuloMenuBorrador;
  pantalla: UiPantallaAdmin;
  acciones: ModuloAccionBorrador[];
  botones: ModuloBotonBorrador[];
  cuerpos: ModuloCuerpoBorrador[];
  filtros: ModuloFiltroBorrador[];
}

/** Clave temporal estable para referencias dentro del payload. */
export function nuevaClave(prefijo: string): string {
  return `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function crearModuloVacio(): ModuloBorrador {
  return {
    menu: {
      modo: 'CREAR',
      menuId: null,
      label: '',
      descripcion: '',
      pathWeb: '',
      pathApp: '',
      icono: 'layout-dashboard',
      color: 'black',
      principal: true,
      parentMenuId: null,
      orden: 0,
      activo: true,
    },
    pantalla: { ...BORRADOR_PANTALLA },
    acciones: [],
    botones: [],
    cuerpos: [],
    filtros: [],
  };
}

/** Convierte lo cargado del backend al borrador del asistente. */
export function moduloDesdeEntidades(
  pantalla: UiPantallaAdmin,
  menu: UiMenuAdmin | null,
  botones: UiBoton[],
  filtros: UiFiltro[],
  cuerpos: UiCuerpoAdmin[],
  acciones: UiAccion[] = []
): ModuloBorrador {
  const botonesBorrador: ModuloBotonBorrador[] = botones.map((boton) => ({
    clave: `boton:${boton.id}`,
    id: boton.id,
    cuerpoId: boton.cuerpoId ?? null,
    codigo: boton.codigo,
    etiqueta: boton.etiqueta,
    icono: boton.icono ?? '',
    variante: boton.variante,
    ambito: boton.ambito,
    orden: boton.orden,
    accionId: boton.accionId || null,
    accionClave: null,
    permisoId: boton.permisoId,
    tooltip: boton.tooltip ?? '',
    visibleSiCampo: boton.visibleSiCampo ?? '',
    visibleSiOperador: boton.visibleSiOperador ?? '',
    visibleSiValor: boton.visibleSiValor ?? '',
    soloEscritorio: boton.soloEscritorio,
    visible: boton.visible,
    activo: boton.activo,
  }));

  const cuerpoBorrador: ModuloCuerpoBorrador[] = cuerpos.map((cuerpo) => ({
    clave: `cuerpo:${cuerpo.id}`,
    id: cuerpo.id,
    codigo: cuerpo.codigo,
    titulo: cuerpo.titulo ?? '',
    tipo: cuerpo.tipo,
    componenteCodigo: cuerpo.componenteCodigo ?? '',
    endpointDatos: cuerpo.endpointDatos ?? '',
    metodoDatos: cuerpo.metodoDatos ?? 'GET',
    paginado: cuerpo.paginado,
    campoIdFila: cuerpo.campoIdFila ?? '',
    campoTotal: cuerpo.campoTotal ?? '',
    ordenPorDefecto: cuerpo.ordenPorDefecto ?? '',
    paramsFijosJson: cuerpo.paramsFijosJson ?? '',
    permisoId: cuerpo.permisoId,
    orden: cuerpo.orden,
    esPredeterminado: cuerpo.esPredeterminado,
    visible: cuerpo.visible,
    activo: cuerpo.activo,
    columnas: (cuerpo.columnas ?? []).map((columna) => ({
      clave: `columna:${columna.id}`,
      id: columna.id,
      codigo: columna.codigo,
      etiqueta: columna.etiqueta,
      origen: columna.origen,
      campoCodigo: columna.campoCodigo ?? '',
      lookupRef: columna.lookupRef ?? '',
      tipoDato: columna.tipoDato,
      alineacion: columna.alineacion,
      anchoPx: columna.anchoPx,
      permisoId: columna.permisoId,
      orden: columna.orden,
      visible: columna.visible,
      activo: columna.activo,
    })),
  }));

  // El backend puede conservar cuerpos ocultos/inactivos marcados como
  // predeterminados. El asistente exige un único predeterminado entre los
  // cuerpos activos para no bloquear la edición de los pasos 4 y 5.
  const activos = cuerpoBorrador.filter((cuerpo) => cuerpo.visible && cuerpo.activo);
  const candidatos = activos.length > 0 ? activos : cuerpoBorrador;
  const predeterminado = candidatos.find((cuerpo) => cuerpo.esPredeterminado) ?? candidatos[0];
  for (const cuerpo of cuerpoBorrador) {
    cuerpo.esPredeterminado = cuerpo === predeterminado;
  }

  // Las acciones existentes usadas por los botones del módulo se cargan al
  // borrador para poder editarlas y para no perder sus parámetros al guardar.
  const usadas = new Set(
    botones
      .map((boton) => boton.accionId)
      .filter((id): id is string => typeof id === 'string' && !!id)
  );
  const accionesBorrador: ModuloAccionBorrador[] = acciones
    .filter((accion) => usadas.has(accion.id))
    .map((accion) => ({
      clave: `accion:${accion.id}`,
      id: accion.id,
      codigo: accion.codigo,
      descripcion: accion.descripcion ?? '',
      tipo: accion.tipo,
      ejecucion: accion.ejecucion,
      manejadorCodigo: accion.manejadorCodigo ?? '',
      endpoint: accion.endpoint ?? '',
      metodoHttp: accion.metodoHttp ?? '',
      parametrosJson: accion.parametrosJson ?? '',
      requiereConfirmacion: accion.requiereConfirmacion,
      confirmacionTitulo: accion.confirmacionTitulo ?? '',
      confirmacionTexto: accion.confirmacionTexto ?? '',
      activo: accion.activo,
    }));

  const claveFiltro = (id: string | null): string => (id ? `filtro:${id}` : '');

  // Se ordena por `orden` y se renumera 1..n: el backend admite 0/duplicados y
  // el asistente trabaja con una secuencia limpia y sin huecos.
  const filtrosBorrador: ModuloFiltroBorrador[] = [...filtros]
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
    .map((filtro, indice) => ({
      clave: `filtro:${filtro.id}`,
      id: filtro.id,
      cuerpoId: filtro.cuerpoId ?? null,
      codigo: filtro.codigo,
      etiqueta: filtro.etiqueta,
      tipoControl: filtro.tipoControl,
      campoQuery: filtro.campoQuery,
      operador: filtro.operador,
      orden: indice + 1,
      anchoPx: filtro.anchoPx,
      placeholder: filtro.placeholder ?? '',
      fuenteTipo: filtro.fuenteTipo,
      fuenteRef: filtro.fuenteRef ?? '',
      fuenteValorCampo: filtro.fuenteValorCampo ?? '',
      fuenteTextoCampo: filtro.fuenteTextoCampo ?? '',
      valorPorDefecto: filtro.valorPorDefecto ?? '',
      dependerDeClave: claveFiltro(filtro.dependerDeFiltroId),
      limpiarSiNoCoincide: filtro.limpiarSiNoCoincide,
      visible: filtro.visible,
      activo: filtro.activo,
    }));

  return {
    menu: menu
      ? {
          modo: 'EDITAR',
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
        }
      : {
          modo: 'EXISTENTE',
          menuId: pantalla.menuId,
          label: '',
          descripcion: '',
          pathWeb: '',
          pathApp: '',
          icono: 'layout-dashboard',
          color: 'black',
          principal: true,
          parentMenuId: null,
          orden: 0,
          activo: true,
        },
    pantalla: { ...pantalla },
    acciones: accionesBorrador,
    botones: botonesBorrador,
    cuerpos: cuerpoBorrador,
    filtros: filtrosBorrador,
  };
}

const vacioANull = (valor: string): string | null => (valor.trim() ? valor.trim() : null);

/** Payload exacto que espera `GuardarModuloDto` del backend. */
export function moduloAPayload(borrador: ModuloBorrador): Record<string, unknown> {
  const { menu, pantalla } = borrador;

  const payload: Record<string, unknown> = {
    pantalla: {
      codigo: pantalla.codigo.trim().toUpperCase(),
      tipo: pantalla.tipo,
      layout: pantalla.layout,
      componenteCodigo:
        pantalla.tipo === 'ESPECIAL' ? vacioANull(pantalla.componenteCodigo ?? '') : null,
      tituloOverride: vacioANull(pantalla.tituloOverride ?? ''),
      iconoOverride: vacioANull(pantalla.iconoOverride ?? ''),
      mostrarBreadcrumb: pantalla.mostrarBreadcrumb,
      mostrarEncabezado: pantalla.mostrarEncabezado,
      mostrarFiltros: pantalla.mostrarFiltros,
      orden: pantalla.orden,
      visible: pantalla.visible,
      activo: pantalla.activo,
    },
  };

  if (menu.modo === 'EXISTENTE') {
    payload['menuId'] = menu.menuId;
  } else {
    payload['menu'] = {
      label: menu.label.trim(),
      descripcion: menu.descripcion.trim(),
      pathWeb: menu.pathWeb.trim(),
      pathApp: menu.pathApp.trim(),
      icono: menu.icono.trim(),
      color: menu.color.trim() || 'black',
      principal: menu.principal,
      parentMenuId: menu.principal ? null : menu.parentMenuId,
      orden: menu.orden,
      activo: menu.activo,
    };
  }

  if (pantalla.version !== undefined) payload['version'] = pantalla.version;

  payload['acciones'] = borrador.acciones.map((accion) => ({
    clave: accion.clave,
    codigo: accion.codigo.trim().toUpperCase(),
    descripcion: vacioANull(accion.descripcion),
    tipo: accion.tipo,
    ejecucion: accion.ejecucion,
    manejadorCodigo: vacioANull(accion.manejadorCodigo),
    endpoint: vacioANull(accion.endpoint),
    metodoHttp: accion.metodoHttp || null,
    parametrosJson: vacioANull(accion.parametrosJson),
    requiereConfirmacion: accion.requiereConfirmacion,
    confirmacionTitulo: vacioANull(accion.confirmacionTitulo),
    confirmacionTexto: vacioANull(accion.confirmacionTexto),
    activo: accion.activo,
  }));

  payload['botones'] = borrador.botones.map((boton) => ({
    clave: boton.clave,
    ...(boton.id ? { id: boton.id } : {}),
    cuerpoId: boton.cuerpoId ?? null,
    codigo: boton.codigo.trim().toUpperCase(),
    etiqueta: boton.etiqueta.trim(),
    icono: vacioANull(boton.icono),
    variante: boton.variante,
    ambito: boton.ambito,
    orden: boton.orden,
    ...(boton.accionId
      ? { accionId: boton.accionId }
      : boton.accionClave
        ? { accionClave: boton.accionClave }
        : {}),
    permisoId: boton.permisoId,
    tooltip: vacioANull(boton.tooltip),
    visibleSiCampo: vacioANull(boton.visibleSiCampo),
    visibleSiOperador: boton.visibleSiOperador || null,
    visibleSiValor: vacioANull(boton.visibleSiValor),
    soloEscritorio: boton.soloEscritorio,
    visible: boton.visible,
    activo: boton.activo,
  }));

  payload['cuerpos'] = borrador.cuerpos.map((cuerpo) => ({
    clave: cuerpo.clave,
    ...(cuerpo.id ? { id: cuerpo.id } : {}),
    codigo: cuerpo.codigo.trim().toUpperCase(),
    titulo: vacioANull(cuerpo.titulo),
    tipo: cuerpo.tipo,
    componenteCodigo:
      cuerpo.tipo === 'COMPONENTE' ? vacioANull(cuerpo.componenteCodigo) : null,
    endpointDatos: cuerpo.tipo === 'TABLA' ? vacioANull(cuerpo.endpointDatos) : null,
    metodoDatos: cuerpo.metodoDatos || null,
    paginado: cuerpo.paginado,
    campoIdFila: vacioANull(cuerpo.campoIdFila),
    campoTotal: vacioANull(cuerpo.campoTotal),
    ordenPorDefecto: vacioANull(cuerpo.ordenPorDefecto),
    paramsFijosJson: vacioANull(cuerpo.paramsFijosJson),
    permisoId: cuerpo.permisoId,
    orden: cuerpo.orden,
    esPredeterminado: cuerpo.esPredeterminado,
    visible: cuerpo.visible,
    activo: cuerpo.activo,
    columnas: cuerpo.columnas.map((columna) => ({
      clave: columna.clave,
      ...(columna.id ? { id: columna.id } : {}),
      codigo: columna.codigo.trim().toUpperCase(),
      etiqueta: columna.etiqueta.trim(),
      origen: columna.origen,
      campoCodigo: vacioANull(columna.campoCodigo),
      lookupRef: vacioANull(columna.lookupRef),
      tipoDato: columna.tipoDato,
      alineacion: columna.alineacion,
      anchoPx: columna.anchoPx,
      formateadorCodigo: null,
      permisoId: columna.permisoId,
      orden: columna.orden,
      visible: columna.visible,
      activo: columna.activo,
    })),
  }));

  payload['filtros'] = borrador.filtros.map((filtro) => ({
    clave: filtro.clave,
    ...(filtro.id ? { id: filtro.id } : {}),
    cuerpoId: filtro.cuerpoId ?? null,
    codigo: filtro.codigo.trim().toUpperCase(),
    etiqueta: filtro.etiqueta.trim(),
    tipoControl: filtro.tipoControl,
    campoQuery: filtro.campoQuery.trim(),
    operador: filtro.operador,
    orden: filtro.orden,
    anchoPx: filtro.anchoPx,
    placeholder: vacioANull(filtro.placeholder),
    fuenteTipo: filtro.fuenteTipo,
    fuenteRef: vacioANull(filtro.fuenteRef),
    fuenteValorCampo: vacioANull(filtro.fuenteValorCampo),
    fuenteTextoCampo: vacioANull(filtro.fuenteTextoCampo),
    valorPorDefecto: vacioANull(filtro.valorPorDefecto),
    dependerDeClave: filtro.dependerDeClave || null,
    limpiarSiNoCoincide: filtro.limpiarSiNoCoincide,
    visible: filtro.visible,
    activo: filtro.activo,
  }));

  return payload;
}
