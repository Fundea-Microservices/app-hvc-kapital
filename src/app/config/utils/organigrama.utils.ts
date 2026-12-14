import type { CatalogoOpcionDto } from '../../../interfaces/catalogos';
import {
  OrganigramaNodoDto,
  SuplenteOrganigramaDto,
  TIPO_LINEA_PUNTEADA,
} from '../../../interfaces/estructura-organizacional';

// ============================================================================
// TEMA PARAMETRIZABLE
// ============================================================================

export interface EstiloNodoOrganigrama {
  fondo: string;
  borde: string;
  texto: string;
  acento: string;
}

export interface EstiloLineaOrganigrama {
  trazo: string;
  ancho: number;
  guion: string | null;
}

export interface TemaOrganigrama {
  /** Color por `codigo` de NIVEL_JERARQUICO. */
  coloresPorNivel: Record<string, EstiloNodoOrganigrama>;
  /** Paleta de respaldo para niveles nuevos, indexada por `orden`. */
  paletaFallback: EstiloNodoOrganigrama[];
  /** Estilo de los puestos con TIPO_LINEA = PUNTEADA (asesoría / comité). */
  nodoPunteado: EstiloNodoOrganigrama;
  lineasPorTipo: Record<string, EstiloLineaOrganigrama>;
  lineaPorDefecto: EstiloLineaOrganigrama;
  resaltado: { trazo: string };
  inactivo: { opacidad: number };
}

/**
 * Paleta oficial HVC Kapital aplicada por código de nivel jerárquico.
 * Si el negocio agrega niveles, `paletaFallback` los resuelve por `orden`.
 */
export const TEMA_HVC: TemaOrganigrama = {
  coloresPorNivel: {
    DIRECTIVO: { fondo: '#071737', borde: '#071737', texto: '#ffffff', acento: '#FA9A37' },
    GERENCIAL: { fondo: '#1E335E', borde: '#071737', texto: '#ffffff', acento: '#FCC232' },
    JEFATURA: { fondo: '#A4ABBD', borde: '#8D9EBF', texto: '#071737', acento: '#1E335E' },
    OPERATIVO: { fondo: '#F9D3AD', borde: '#FA9A37', texto: '#071737', acento: '#1E335E' },
  },
  paletaFallback: [
    { fondo: '#071737', borde: '#071737', texto: '#ffffff', acento: '#FA9A37' },
    { fondo: '#1E335E', borde: '#071737', texto: '#ffffff', acento: '#FCC232' },
    { fondo: '#A4ABBD', borde: '#8D9EBF', texto: '#071737', acento: '#1E335E' },
    { fondo: '#F9D3AD', borde: '#FA9A37', texto: '#071737', acento: '#1E335E' },
  ],
  // Naranja fuerte de fondo con letras en azul fuerte: las ramas de
  // asesoría/comité (línea punteada) se leen como acento dentro del organigrama.
  nodoPunteado: { fondo: '#FA9A37', borde: '#1E335E', texto: '#1E335E', acento: '#071737' },
  lineasPorTipo: {
    SOLIDA: { trazo: '#1E335E', ancho: 2, guion: null },
    PUNTEADA: { trazo: '#FA9A37', ancho: 2, guion: '7 6' },
  },
  lineaPorDefecto: { trazo: '#8D9EBF', ancho: 2, guion: null },
  resaltado: { trazo: '#FA9A37' },
  inactivo: { opacidad: 0.6 },
};

export function estiloDeNivel(
  codigo: string | null | undefined,
  orden: number,
  tema: TemaOrganigrama = TEMA_HVC
): EstiloNodoOrganigrama {
  const porCodigo = codigo ? tema.coloresPorNivel[codigo] : undefined;
  if (porCodigo) return porCodigo;

  const paleta = tema.paletaFallback;
  if (!paleta.length) {
    return { fondo: '#ffffff', borde: '#CBD5E1', texto: '#071737', acento: '#1E335E' };
  }
  const indice = orden > 0 ? (orden - 1) % paleta.length : 0;
  return paleta[indice];
}

export function estiloDeLinea(
  tipoLineaCodigo: string | null | undefined,
  tema: TemaOrganigrama = TEMA_HVC
): EstiloLineaOrganigrama {
  const porCodigo = tipoLineaCodigo ? tema.lineasPorTipo[tipoLineaCodigo] : undefined;
  return porCodigo ?? tema.lineaPorDefecto;
}

export interface LeyendaNivel {
  codigo: string;
  nombre: string;
  color: string;
}

export interface LeyendaLinea {
  codigo: string;
  nombre: string;
  color: string;
  guion: string | null;
}

/** La leyenda se genera en ejecución: agrega niveles o tipos nuevos sin tocar código. */
export function construirLeyenda(
  niveles: CatalogoOpcionDto[],
  tiposLinea: CatalogoOpcionDto[],
  tema: TemaOrganigrama = TEMA_HVC
): { niveles: LeyendaNivel[]; lineas: LeyendaLinea[] } {
  return {
    niveles: [...niveles]
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
      .map((n) => ({
        codigo: n.codigo,
        nombre: n.nombre,
        color: estiloDeNivel(n.codigo, n.orden, tema).fondo,
      })),
    lineas: [...tiposLinea]
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
      .map((t) => {
        const estilo = estiloDeLinea(t.codigo, tema);
        return { codigo: t.codigo, nombre: t.nombre, color: estilo.trazo, guion: estilo.guion };
      }),
  };
}

// ============================================================================
// LAYOUT PARAMETRIZABLE
// ============================================================================

export interface OrganigramaLayoutConfig {
  anchoNodo: number;
  altoNodo: number;
  /** Separación horizontal mínima entre dos puestos vecinos, en cualquier nivel. */
  gapHorizontal: number;
  /**
   * Separación horizontal del riel de asesoría/comité (línea punteada): más
   * corta que `gapHorizontal` para que el riel quede pegado al tronco del padre.
   * Se usa tanto entre el borde del padre y el riel como entre los punteados
   * del mismo lado y contra el tramo del bus sólido; al ser solo un colchón,
   * reducirlo comprime el riel sin desplazar ninguna línea.
   */
  gapRiel: number;
  /** Separación entre niveles jerárquicos visibles. */
  gapVertical: number;
  /** Separación vertical reducida para cadenas de hijo único. */
  gapVerticalCadena: number;
  /** Separación vertical entre las tarjetas apiladas del último nivel. */
  gapApilado: number;
  /** Sangría de los subordinados apilados respecto a su puesto superior. */
  indentacionApilado: number;
  margen: number;
}

export const LAYOUT_POR_DEFECTO: OrganigramaLayoutConfig = {
  anchoNodo: 168,
  altoNodo: 68,
  gapHorizontal: 24,
  gapRiel: 8,
  gapVertical: 44,
  gapVerticalCadena: 34,
  gapApilado: 16,
  indentacionApilado: 24,
  margen: 32,
};

/**
 * Orden explícito y estable de hermanos, independiente del orden que entregue
 * el API: las ramas de asesoría/comité (línea punteada) se ordenan primero para
 * que el reparto izquierda/derecha del riel lateral sea determinista; después
 * el nivel jerárquico, el código (natural, DIR-2 antes de DIR-10), el nombre y,
 * por último, el id para desempatar.
 */
function compararHermanos(a: OrganigramaNodoDto, b: OrganigramaNodoDto): number {
  const punteadaA = a.tipoLinea?.codigo === TIPO_LINEA_PUNTEADA ? 0 : 1;
  const punteadaB = b.tipoLinea?.codigo === TIPO_LINEA_PUNTEADA ? 0 : 1;
  if (punteadaA !== punteadaB) return punteadaA - punteadaB;

  const nivelA = a.nivelJerarquico?.orden ?? 0;
  const nivelB = b.nivelJerarquico?.orden ?? 0;
  if (nivelA !== nivelB) return nivelA - nivelB;

  const porCodigo = a.codigo.localeCompare(b.codigo, 'es', { numeric: true, sensitivity: 'base' });
  if (porCodigo !== 0) return porCodigo;

  const porNombre = a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
  if (porNombre !== 0) return porNombre;

  return a.id.localeCompare(b.id, 'es', { numeric: true });
}

export interface PuntoOrganigrama {
  x: number;
  y: number;
}

export type TipoArista = 'SOLIDA' | 'PUNTEADA';

export interface NodoOrganigramaVm {
  id: string;
  codigo: string;
  nombre: string;
  areaNombre: string | null;
  nivelCodigo: string | null;
  nivelNombre: string | null;
  nivelOrden: number;
  tipoLineaCodigo: string | null;
  tipoLineaNombre: string | null;
  suplente: SuplenteOrganigramaDto | null;
  activo: boolean;
  coincide: boolean;
  esRaiz: boolean;
  /** Depende de un puesto que no está visible (inactivo o filtrado). */
  esHuerfano: boolean;
  padreId: string | null;
  profundidad: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  estilo: EstiloNodoOrganigrama;
}

export interface AristaOrganigramaVm {
  id: string;
  origen: PuntoOrganigrama;
  destino: PuntoOrganigrama;
  tipo: TipoArista;
  puntos: PuntoOrganigrama[];
  resaltada: boolean;
}

export interface GrafoOrganigrama {
  nodos: NodoOrganigramaVm[];
  aristas: AristaOrganigramaVm[];
  limites: { ancho: number; alto: number };
}

interface NodoTrabajo {
  api: OrganigramaNodoDto;
  hijos: NodoTrabajo[];
  padreId: string | null;
  profundidad: number;
  esHuerfano: boolean;
  x: number;
  y: number;
}

/**
 * Subárbol medido por contornos: `izq[d]` y `der[d]` son los extremos
 * horizontales del subárbol en la profundidad relativa `d` (0 = el propio
 * nodo), respecto al eje del nodo.
 */
interface ContornoSubarbol {
  nodo: NodoTrabajo;
  hijos: ContornoSubarbol[];
  /** Asesoría / comité (línea punteada): no cuelgan como hijos, van al costado. */
  staff: ContornoSubarbol[];
  /** Desplazamiento horizontal respecto al padre (o al eje virtual de raíces). */
  dx: number;
  /** Desplazamiento vertical respecto al borde superior del padre. */
  dy: number;
  izq: number[];
  der: number[];
  /** Altura total del subárbol (tarjetas + separaciones). */
  alto: number;
}

function tipoDeLinea(nodo: OrganigramaNodoDto): TipoArista {
  return nodo.tipoLinea?.codigo === TIPO_LINEA_PUNTEADA ? 'PUNTEADA' : 'SOLIDA';
}

/** Lista plana del árbol (para búsquedas, conteos y descendientes). */
export function aplanarArbol(arbol: OrganigramaNodoDto[]): OrganigramaNodoDto[] {
  const resultado: OrganigramaNodoDto[] = [];
  const visitados = new Set<string>();
  const recorrer = (nodos: OrganigramaNodoDto[]): void => {
    for (const nodo of nodos) {
      if (visitados.has(nodo.id)) continue;
      visitados.add(nodo.id);
      resultado.push(nodo);
      recorrer(nodo.hijos ?? []);
    }
  };
  recorrer(arbol);
  return resultado;
}

/**
 * Convierte el árbol anidado del API en un grafo posicionado (nodos + aristas).
 *
 * Reglas:
 * - Todos los nodos comparten `anchoNodo` × `altoNodo`.
 * - Los hermanos se ordenan explícitamente (`compararHermanos`), de modo que
 *   el dibujo no cambia si el API altera el orden de `hijos`.
 * - La posición horizontal usa un layout por contornos (Reingold–Tilford): cada
 *   subárbol se desplaza solo lo necesario para no invadir al vecino. Las
 *   tarjetas de una misma fila quedan a `gapHorizontal` cuando el espacio lo
 *   permite; si una de ellas tiene una fila de hijos más ancha, la separación
 *   en su fila crece lo justo para que esas tarjetas hijas no se solapen.
 * - El padre se centra sobre su primer y último hijo.
 * - La separación vertical usa la profundidad, con `gapVerticalCadena` en
 *   cadenas de hijo único (un solo subordinado) para no estirar el dibujo.
 * - En el último nivel de cada rama (todos los subordinados son hojas) los
 *   puestos se apilan en vertical, con sangría y colgando de un único tallo, para
 *   no ensanchar el organigrama.
 * - Los puestos de asesoría/comité (línea punteada) NO se dibujan como hijos:
 *   forman un nivel intermedio propio entre el padre y la primera generación
 *   jerárquica. Si el padre tiene punteados, se reparten de a uno por lado del
 *   tronco (izquierda, derecha) y, con más de dos, se abre otra fila debajo
 *   alargando el tronco, repitiendo el reparto. Cada punteado se enlaza con un
 *   bus horizontal propio a la altura de su tarjeta, sin rama vertical: los
 *   buses no se enlazan entre sí, el único tramo compartido es el tronco. Los
 *   hijos sólidos bajan todas esas filas de modo que ambas ramas nunca se leen
 *   como hermanas. El bus sólido de los hijos, en cambio, se dibuja a media
 *   separación vertical estándar sobre ellos (no en el punto medio del hueco),
 *   así la línea se ve igual que en cualquier nivel jerárquico y no queda
 *   levantada junto al riel ni obliga a tallos larguísimos.
 * - Raíces múltiples y ramas huérfanas se distribuyen en la banda superior.
 * - Un `Set` de visitados protege el recorrido ante ciclos anómalos.
 */
export function construirGrafo(
  arbol: OrganigramaNodoDto[],
  config: Partial<OrganigramaLayoutConfig> = {},
  tema: TemaOrganigrama = TEMA_HVC
): GrafoOrganigrama {
  const cfg: OrganigramaLayoutConfig = { ...LAYOUT_POR_DEFECTO, ...config };
  const { anchoNodo: ancho, altoNodo: alto } = cfg;

  if (!arbol.length) {
    return { nodos: [], aristas: [], limites: { ancho: 0, alto: 0 } };
  }

  // 1) Índice global para detectar ramas huérfanas.
  const indice = new Map<string, OrganigramaNodoDto>();
  const indexar = (nodos: OrganigramaNodoDto[]): void => {
    for (const nodo of nodos) {
      if (indice.has(nodo.id)) continue;
      indice.set(nodo.id, nodo);
      indexar(nodo.hijos ?? []);
    }
  };
  indexar(arbol);

  // 2) Árbol de trabajo con hermanos ya ordenados.
  const visitados = new Set<string>();
  const construir = (
    api: OrganigramaNodoDto,
    padreId: string | null,
    profundidad: number
  ): NodoTrabajo | null => {
    if (visitados.has(api.id)) return null;
    visitados.add(api.id);

    const trabajo: NodoTrabajo = {
      api,
      hijos: [],
      padreId,
      profundidad,
      esHuerfano:
        padreId === null && !!api.puestoSuperiorId && !indice.has(api.puestoSuperiorId),
      x: 0,
      y: 0,
    };

    for (const hijo of [...(api.hijos ?? [])].sort(compararHermanos)) {
      const construido = construir(hijo, api.id, profundidad + 1);
      if (construido) trabajo.hijos.push(construido);
    }

    return trabajo;
  };

  const raices: NodoTrabajo[] = [];
  for (const nodo of [...arbol].sort(compararHermanos)) {
    const raiz = construir(nodo, null, 0);
    if (raiz) raices.push(raiz);
  }

  const esPunteada = (nodo: NodoTrabajo): boolean =>
    nodo.api.tipoLinea?.codigo === TIPO_LINEA_PUNTEADA;

  /** Subordinados jerárquicos (línea sólida): forman el árbol. */
  const hijosJerarquicos = (nodo: NodoTrabajo): NodoTrabajo[] =>
    nodo.hijos.filter((hijo) => !esPunteada(hijo));

  /** Asesoría / comité (línea punteada): se dibujan al costado del tronco. */
  const hijosAsesoria = (nodo: NodoTrabajo): NodoTrabajo[] => nodo.hijos.filter(esPunteada);

  /** Cadena sin ramificación: un único subordinado jerárquico. */
  const esCadena = (nodo: NodoTrabajo): boolean => hijosJerarquicos(nodo).length === 1;

  /**
   * Último nivel de la rama (los subordinados son hojas, Nivel Operativo): se
   * dibujan apilados en una sola columna. Un puesto que solo tiene
   * asesoría/comité no es hoja: ese subárbol ocupa su propia fila y se apilaría
   * encima de sí mismo, dejando el tallo encima de los punteados.
   */
  const apilaUltimosHijos = (hijos: ContornoSubarbol[]): boolean =>
    hijos.length > 1 &&
    hijos.every((hijo) => hijo.hijos.length === 0 && hijo.staff.length === 0);

  const gapVerticalDe = (nodo: NodoTrabajo): number =>
    esCadena(nodo) ? cfg.gapVerticalCadena : cfg.gapVertical;

  // 3) Contornos: mide cada subárbol y ubica a los hermanos sin invadirse.
  /**
   * Coloca hermanos de izquierda a derecha y devuelve el contorno combinado.
   * `desfase` es la profundidad del primer nivel del contorno dentro del padre
   * (0 para las raíces, 1 para los hijos de un nodo).
   */
  const colocarHermanos = (
    hermanos: ContornoSubarbol[],
    desfase: number
  ): { izq: number[]; der: number[] } => {
    const izqAcum: number[] = [];
    const derAcum: number[] = [];

    hermanos.forEach((hermano, i) => {
      let dx = 0;

      if (i > 0) {
        let requerido = -Infinity;
        const niveles = Math.max(derAcum.length, hermano.izq.length + desfase);
        for (let nivel = desfase; nivel < niveles; nivel++) {
          const bordeDerecho = derAcum[nivel];
          const bordeIzquierdo = hermano.izq[nivel - desfase];
          if (bordeDerecho === undefined || bordeIzquierdo === undefined) continue;
          requerido = Math.max(requerido, bordeDerecho + cfg.gapHorizontal - bordeIzquierdo);
        }
        dx = Number.isFinite(requerido) ? requerido : ancho + cfg.gapHorizontal;
      }

      hermano.dx = dx;

      const fin = Math.max(hermano.izq.length, hermano.der.length);
      for (let d = 0; d < fin; d++) {
        const nivel = d + desfase;
        const izq = hermano.izq[d] + dx;
        const der = hermano.der[d] + dx;
        if (izqAcum[nivel] === undefined || izq < izqAcum[nivel]) izqAcum[nivel] = izq;
        if (derAcum[nivel] === undefined || der > derAcum[nivel]) derAcum[nivel] = der;
      }
    });

    return { izq: izqAcum, der: derAcum };
  };

  /** Caja envolvente de un subárbol respecto al eje de su propio nodo. */
  const extensionDe = (
    contorno: ContornoSubarbol
  ): { min: number; max: number; ancho: number } => {
    let min = Infinity;
    let max = -Infinity;
    const fin = Math.max(contorno.izq.length, contorno.der.length);
    for (let d = 0; d < fin; d++) {
      const izq = contorno.izq[d];
      const der = contorno.der[d];
      if (izq !== undefined) min = Math.min(min, izq);
      if (der !== undefined) max = Math.max(max, der);
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { min: -ancho / 2, max: ancho / 2, ancho };
    }
    return { min, max, ancho: max - min };
  };

  const medir = (nodo: NodoTrabajo): ContornoSubarbol => {
    const hijos = hijosJerarquicos(nodo).map(medir);
    const staff = hijosAsesoria(nodo).map(medir);
    const contorno: ContornoSubarbol = {
      nodo,
      hijos,
      staff,
      dx: 0,
      dy: 0,
      izq: [],
      der: [],
      alto,
    };

    contorno.izq[0] = -ancho / 2;
    contorno.der[0] = ancho / 2;

    const gap = gapVerticalDe(nodo);

    // Asesoría/comité ocupa filas propias (jerarquía intermedia) entre el padre
    // y la primera generación jerárquica: un nodo por lado del tronco y, cuando
    // hay más de dos, otra fila debajo (el tronco se alarga). Si hay punteados,
    // los hijos sólidos bajan todos esos niveles para que no se lean como
    // hermanos.
    const pasoStaff = alto + gap;
    /** Centro de la primera fila de punteados. */
    const filaStaff = alto + gap;
    /** Filas de punteados necesarias: un nodo por lado. */
    const filasStaff = Math.ceil(staff.length / 2);
    /** Niveles que ocupa el bloque intermedio en los contornos. */
    const desfaseHijos = staff.length ? filasStaff : 0;

    // Reparto horizontal de los punteados (un nodo por lado, alternando) y su
    // altura: cada fila arranca debajo de todo lo que cuelga de las anteriores,
    // para que el bus de cada nodo tenga el camino libre hasta el tronco.
    const conExtension = staff.map((contornoStaff) => ({
      contorno: contornoStaff,
      ext: extensionDe(contornoStaff),
    }));

    const fondoPorFila: number[] = [];
    conExtension.forEach((item, i) => {
      const fila = Math.floor(i / 2);
      const nominal = filaStaff + fila * pasoStaff;
      const techoPrevio = fondoPorFila[fila - 1];
      item.contorno.dy =
        fila > 0 && techoPrevio !== undefined
          ? Math.max(nominal, techoPrevio + cfg.gapVertical + alto / 2)
          : nominal;

      const fondo = item.contorno.dy + item.contorno.alto - alto / 2;
      fondoPorFila[fila] = Math.max(fondoPorFila[fila] ?? -Infinity, fondo);
    });

    /** Fondo común de todo el bloque de punteados, relativo al padre. */
    const fondoStaff = fondoPorFila.reduce((max, fondo) => Math.max(max, fondo), 0);

    /** Fila (centro a centro) de la primera generación jerárquica. */
    const primerFila = staff.length ? fondoStaff + cfg.gapVertical + alto / 2 : alto + gap;

    if (hijos.length && apilaUltimosHijos(hijos)) {
      // Último nivel: los subordinados se apilan en una sola columna, con
      // sangría, compartiendo el mismo tallo vertical.
      let siguienteY = primerFila;
      let izqCaja = -ancho / 2;
      let derCaja = ancho / 2;

      hijos.forEach((hijo) => {
        hijo.dx = cfg.indentacionApilado;
        hijo.dy = siguienteY;
        siguienteY = hijo.dy + hijo.alto + cfg.gapApilado;

        for (let d = 0; d < hijo.izq.length; d++) {
          izqCaja = Math.min(izqCaja, hijo.dx + hijo.izq[d]);
          derCaja = Math.max(derCaja, hijo.dx + hijo.der[d]);
        }
      });

      const ultimo = hijos[hijos.length - 1];
      contorno.alto = ultimo.dy + ultimo.alto;

      // El bloque ocupa el mismo ancho en todas las filas que cubre: así una
      // rama vecina no puede cruzarlo aunque esté a otra altura. Se reserva con
      // la fila más corta posible (`gapVerticalCadena`) para no dejar huecos.
      const paso = alto + cfg.gapVerticalCadena;
      const filas = Math.max(1, Math.floor((contorno.alto + alto / 2) / paso));
      for (let nivel = 1; nivel <= filas; nivel++) {
        contorno.izq[nivel + desfaseHijos] = izqCaja;
        contorno.der[nivel + desfaseHijos] = derCaja;
      }
    } else if (hijos.length) {
      const acumulado = colocarHermanos(hijos, 1);

      // El padre se centra entre su primer y último hijo.
      const centro = (hijos[0].dx + hijos[hijos.length - 1].dx) / 2;
      for (const hijo of hijos) {
        hijo.dx -= centro;
        hijo.dy = primerFila;
        contorno.alto = Math.max(contorno.alto, hijo.dy + hijo.alto);
      }

      for (let nivel = 1; nivel < acumulado.izq.length; nivel++) {
        contorno.izq[nivel + desfaseHijos] = acumulado.izq[nivel] - centro;
        contorno.der[nivel + desfaseHijos] = acumulado.der[nivel] - centro;
      }
    }

    if (!staff.length) return contorno;

    // Riel de asesoría/comité: un nodo por lado del tronco (izquierda, derecha)
    // en cada fila. Con más de dos punteados se abre otra fila debajo, el tronco
    // se alarga y se repite el mismo reparto: 1 → izq; 2 → izq + der;
    // 3 → izq + der, luego izq; 4 → izq + der, izq + der; y así sucesivamente.
    // Cada nodo tiene su propio bus horizontal a su altura; solo comparten el
    // tronco, así que nunca se enlazan entre sí.
    //
    // El nodo se pega al tronco (a `gapRiel` del borde del padre) y solo se aleja
    // lo necesario para no invadir, en cada fila que comparte, el bloque
    // jerárquico de abajo.
    conExtension.forEach((item, i) => {
      const { contorno: staffContorno } = item;
      const fila = Math.floor(i / 2);
      const porIzquierda = i % 2 === 0;

      // Posición ideal: borde interior del subárbol a un `gapRiel` del eje.
      let dx = porIzquierda
        ? -ancho / 2 - cfg.gapRiel - item.ext.max
        : ancho / 2 + cfg.gapRiel - item.ext.min;

      const filas = Math.max(staffContorno.izq.length, staffContorno.der.length);

      // Se abre lo justo contra lo que ya ocupa el bloque jerárquico en las
      // filas que caen por debajo del riel; los punteados de otras filas no
      // cuentan porque están a otra altura.
      for (let d = 0; d < filas; d++) {
        const baseIzq = staffContorno.izq[d];
        const baseDer = staffContorno.der[d];
        if (baseIzq === undefined || baseDer === undefined) continue;

        const nivel = d + 1 + fila;
        if (nivel <= filasStaff) continue;

        if (porIzquierda) {
          const tope = contorno.izq[nivel];
          if (tope === undefined) continue;
          const exceso = baseDer + dx - (tope - cfg.gapRiel);
          if (exceso > 0) dx -= exceso;
        } else {
          const tope = contorno.der[nivel];
          if (tope === undefined) continue;
          const exceso = tope + cfg.gapRiel - (baseIzq + dx);
          if (exceso > 0) dx += exceso;
        }
      }

      staffContorno.dx = dx;

      // El bloque ocupa su fila y, si cuelga algo de él, las filas de abajo.
      for (let d = 0; d < filas; d++) {
        const nivel = d + 1 + fila;
        const izq = staffContorno.izq[d];
        const der = staffContorno.der[d];
        if (izq === undefined || der === undefined) continue;

        if (contorno.izq[nivel] === undefined || izq + dx < contorno.izq[nivel]) {
          contorno.izq[nivel] = izq + dx;
        }
        if (contorno.der[nivel] === undefined || der + dx > contorno.der[nivel]) {
          contorno.der[nivel] = der + dx;
        }
      }

      contorno.alto = Math.max(contorno.alto, staffContorno.dy + staffContorno.alto);

      // El tronco atraviesa esta fila hasta la siguiente: se reserva su franja
      // para que ningún subárbol vecino quede sobre él.
      const nivelFila = fila + 1;
      contorno.izq[nivelFila] = Math.min(contorno.izq[nivelFila] ?? Infinity, -cfg.gapRiel);
      contorno.der[nivelFila] = Math.max(contorno.der[nivelFila] ?? -Infinity, cfg.gapRiel);
    });

    return contorno;
  };

  // 4) Ubicación de nodos y aristas.
  const nodosVm: NodoOrganigramaVm[] = [];
  const aristas: AristaOrganigramaVm[] = [];

  const registrarNodo = (nodo: NodoTrabajo, x: number, y: number): void => {
    const { api } = nodo;
    nodosVm.push({
      id: api.id,
      codigo: api.codigo,
      nombre: api.nombre,
      areaNombre: api.area?.nombre ?? null,
      nivelCodigo: api.nivelJerarquico?.codigo ?? null,
      nivelNombre: api.nivelJerarquico?.nombre ?? null,
      nivelOrden: api.nivelJerarquico?.orden ?? 0,
      tipoLineaCodigo: api.tipoLinea?.codigo ?? null,
      tipoLineaNombre: api.tipoLinea?.nombre ?? null,
      suplente: api.puestoSuplente,
      activo: api.activo,
      coincide: api.coincide,
      esRaiz: nodo.padreId === null,
      esHuerfano: nodo.esHuerfano,
      padreId: nodo.padreId,
      profundidad: nodo.profundidad,
      x,
      y,
      ancho,
      alto,
      estilo:
        api.tipoLinea?.codigo === TIPO_LINEA_PUNTEADA
          ? tema.nodoPunteado
          : estiloDeNivel(api.nivelJerarquico?.codigo, api.nivelJerarquico?.orden ?? 0, tema),
    });
  };

  const registrarArista = (padre: NodoTrabajo, hijo: NodoTrabajo, gapVertical: number): void => {
    const inicio: PuntoOrganigrama = { x: padre.x, y: padre.y + alto / 2 };
    const fin: PuntoOrganigrama = { x: hijo.x, y: hijo.y - alto / 2 };
    // El bus se dibuja a media separación vertical estándar por encima del hijo,
    // no a la mitad del hueco: con el riel de punteados la separación real crece
    // un nivel completo y el punto medio dejaría la línea pegada al padre, con
    // tallos larguísimos. Así se ve igual que en cualquier nivel jerárquico.
    const medioY = fin.y - Math.min(gapVertical / 2, cfg.gapVertical / 2);

    aristas.push({
      id: `${padre.api.id}->${hijo.api.id}`,
      origen: inicio,
      destino: fin,
      tipo: tipoDeLinea(hijo.api),
      puntos: [inicio, { x: inicio.x, y: medioY }, { x: fin.x, y: medioY }, fin],
      resaltada: padre.api.coincide || hijo.api.coincide,
    });
  };

  /** Eje del tallo que enlaza a los subordinados apilados. */
  const ejeTallo = (padre: NodoTrabajo): number =>
    padre.x - ancho / 2 + cfg.indentacionApilado / 2;

  /**
   * Conectores de un bloque apilado: un solo tallo vertical y un tramo
   * horizontal hacia cada tarjeta. Todos los subordinados del bloque cuelgan de
   * ese mismo tallo, sin aristas ortogonales adicionales, y como el tallo queda
   * a la izquierda de la columna se ve completo.
   */
  const registrarTallo = (padre: NodoTrabajo, hijos: ContornoSubarbol[]): void => {
    const x = ejeTallo(padre);
    const inicio: PuntoOrganigrama = { x, y: padre.y + alto / 2 };
    const ultimo = hijos[hijos.length - 1].nodo;
    const fin: PuntoOrganigrama = { x, y: ultimo.y };

    aristas.push({
      id: `${padre.api.id}->tallo`,
      origen: inicio,
      destino: fin,
      tipo: 'SOLIDA',
      puntos: [inicio, fin],
      resaltada: padre.api.coincide || hijos.some((hijo) => hijo.nodo.api.coincide),
    });

    for (const hijo of hijos) {
      const desde: PuntoOrganigrama = { x, y: hijo.nodo.y };
      const hasta: PuntoOrganigrama = { x: hijo.nodo.x - ancho / 2, y: hijo.nodo.y };
      aristas.push({
        id: `${padre.api.id}->${hijo.nodo.api.id}`,
        origen: desde,
        destino: hasta,
        tipo: tipoDeLinea(hijo.nodo.api),
        puntos: [desde, hasta],
        resaltada: padre.api.coincide || hijo.nodo.api.coincide,
      });
    }
  };

  /**
   * Conectores de asesoría/comité: el tronco del padre baja hasta la última fila
   * de punteados y de él sale un bus horizontal independiente por cada nodo, a
   * la altura de su tarjeta y sin rama vertical. Los buses nunca se enlazan
   * entre sí: el único tramo compartido es el tronco.
   */
  const registrarConectorStaff = (padre: NodoTrabajo, staff: ContornoSubarbol[]): void => {
    if (!staff.length) return;

    const tronco: PuntoOrganigrama = { x: padre.x, y: padre.y + alto / 2 };
    const finTronco: PuntoOrganigrama = {
      x: padre.x,
      y: Math.max(...staff.map((item) => item.nodo.y)),
    };

    // Tronco común: del borde inferior del padre hasta la última fila.
    aristas.push({
      id: `${padre.api.id}->asesoria`,
      origen: tronco,
      destino: finTronco,
      tipo: TIPO_LINEA_PUNTEADA,
      puntos: [tronco, finTronco],
      resaltada: padre.api.coincide || staff.some((item) => item.nodo.api.coincide),
    });

    // Un bus por nodo, siempre desde el tronco a su propio costado.
    for (const item of staff) {
      const lado = item.nodo.x < padre.x ? -1 : 1;
      const cercano = item.nodo.x - (lado * ancho) / 2;
      if ((cercano - padre.x) * lado <= 0.5) continue;

      const origen: PuntoOrganigrama = { x: padre.x, y: item.nodo.y };
      const destino: PuntoOrganigrama = { x: cercano, y: item.nodo.y };
      aristas.push({
        id: `${padre.api.id}->${item.nodo.api.id}`,
        origen,
        destino,
        tipo: tipoDeLinea(item.nodo.api),
        puntos: [origen, destino],
        resaltada: padre.api.coincide || item.nodo.api.coincide,
      });
    }
  };

  const ubicar = (contorno: ContornoSubarbol, x: number, y: number): void => {
    contorno.nodo.x = x;
    contorno.nodo.y = y;
    registrarNodo(contorno.nodo, x, y);

    const apilado = apilaUltimosHijos(contorno.hijos);
    for (const hijo of contorno.hijos) {
      ubicar(hijo, x + hijo.dx, y + hijo.dy);
      if (!apilado) registrarArista(contorno.nodo, hijo.nodo, hijo.dy - alto);
    }

    if (apilado) registrarTallo(contorno.nodo, contorno.hijos);

    // Asesoría/comité: van en sus propias filas (jerarquía intermedia), nunca
    // como un hijo más del bloque jerárquico; cada uno con su bus desde el tronco.
    for (const staff of contorno.staff) {
      ubicar(staff, x + staff.dx, y + staff.dy);
    }
    registrarConectorStaff(contorno.nodo, contorno.staff);
  };

  const contornosRaiz = raices.map(medir);
  colocarHermanos(contornosRaiz, 0);
  for (const contorno of contornosRaiz) {
    ubicar(contorno, contorno.dx, 0);
  }

  // 5) Normalizar coordenadas para que el lienzo empiece en (margen, margen).
  const xs: number[] = [];
  const ys: number[] = [];
  for (const nodo of nodosVm) {
    xs.push(nodo.x - ancho / 2, nodo.x + ancho / 2);
    ys.push(nodo.y - alto / 2, nodo.y + alto / 2);
  }

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const desplazoX = -minX + cfg.margen;
  const desplazoY = -minY + cfg.margen;

  const desplazar = (punto: PuntoOrganigrama): PuntoOrganigrama => ({
    x: punto.x + desplazoX,
    y: punto.y + desplazoY,
  });

  for (const nodo of nodosVm) {
    nodo.x += desplazoX;
    nodo.y += desplazoY;
  }
  for (const arista of aristas) {
    arista.origen = desplazar(arista.origen);
    arista.destino = desplazar(arista.destino);
    arista.puntos = arista.puntos.map(desplazar);
  }

  return {
    nodos: nodosVm,
    aristas,
    limites: {
      ancho: maxX - minX + cfg.margen * 2,
      alto: maxY - minY + cfg.margen * 2,
    },
  };
}

/** Puntos de una arista como atributo `d` de un `<path>`. */
export function trazarArista(arista: AristaOrganigramaVm): string {
  if (!arista.puntos.length) return '';
  return arista.puntos
    .map((punto, i) => `${i === 0 ? 'M' : 'L'} ${punto.x} ${punto.y}`)
    .join(' ');
}
