import {
  CampoFormularioPuesto,
  PuestoOrganizacionalDto,
} from '../../../interfaces/estructura-organizacional';

export interface ErrorEstructura {
  /** Campo del formulario que debe marcarse, si el error lo identifica. */
  campo: CampoFormularioPuesto | null;
  mensaje: string;
  /** `true` cuando el backend exige autorización de segundo usuario (428). */
  esAutorizacion: boolean;
  /** Código de dominio `ORG-ERR-00X`, cuando aplica. */
  codigo: string | null;
}

const CAMPOS_POR_CODIGO: Record<string, CampoFormularioPuesto> = {
  'ORG-ERR-001': 'puestoSuperiorId',
  'ORG-ERR-002': 'codigo',
  'ORG-ERR-003': 'tipoLineaId',
  'ORG-ERR-004': 'puestoSuperiorId',
  'ORG-ERR-007': 'areaId',
  'ORG-ERR-008': 'puestoSuplenteId',
};

/** Normaliza el cuerpo de error del API a un modelo utilizable por la UI. */
export function mapearErrorEstructura(error: unknown): ErrorEstructura {
  const err = error as
    | { status?: number; error?: { message?: unknown; permisoId?: string } }
    | null
    | undefined;

  const status = err?.status;
  const raw = err?.error?.message;

  if (status === 428) {
    return {
      campo: null,
      mensaje: 'Esta operación requiere la autorización de un segundo usuario.',
      esAutorizacion: true,
      codigo: null,
    };
  }

  if (Array.isArray(raw)) {
    return {
      campo: null,
      mensaje: raw.map((item) => String(item)).join('\n'),
      esAutorizacion: false,
      codigo: null,
    };
  }

  const mensaje =
    typeof raw === 'string' && raw.trim()
      ? raw
      : 'No fue posible completar la operación. Intente nuevamente.';

  const encontrado = /\((ORG-ERR-\d{3})\)/.exec(mensaje);
  const codigo = encontrado?.[1] ?? null;

  return {
    campo: codigo ? CAMPOS_POR_CODIGO[codigo] ?? null : null,
    mensaje,
    esAutorizacion: false,
    codigo,
  };
}

/** Recorta y pasa a mayúsculas, igual que el backend. */
export function normalizarCodigoPuesto(valor: string): string {
  return (valor || '').trim().toUpperCase();
}

export function etiquetaPuesto(
  puesto: Pick<PuestoOrganizacionalDto, 'codigo' | 'nombre'> | null | undefined
): string {
  if (!puesto) return '—';
  return `${puesto.codigo} · ${puesto.nombre}`;
}

/**
 * IDs de los descendientes de un puesto (subordinados directos e indirectos),
 * calculados sobre la lista completa de puestos.
 */
export function descendientesDePuesto(
  id: string,
  puestos: PuestoOrganizacionalDto[]
): Set<string> {
  const resultado = new Set<string>();
  const pendientes = [id];

  while (pendientes.length) {
    const actual = pendientes.pop() as string;
    for (const puesto of puestos) {
      if (puesto.puestoSuperiorId === actual && !resultado.has(puesto.id)) {
        resultado.add(puesto.id);
        pendientes.push(puesto.id);
      }
    }
  }

  return resultado;
}
