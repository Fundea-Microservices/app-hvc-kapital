import { CatalogoDto, CatalogoOpcionDto } from '../../../interfaces/catalogos';

/** Códigos de catálogo/opción: mayúsculas, dígitos, punto, guion y guion bajo. */
export const CATALOGO_CODIGO_PATTERN = /^[A-Z0-9_.-]+$/;

export const CATALOGO_CODIGO_REGEX_ERROR =
  'Solo se permiten letras, números, punto (.), guion (-) y guion bajo (_), sin espacios.';

/** Normaliza un código a mayúsculas y sin espacios laterales. */
export function normalizarCodigo(valor: string): string {
  return String(valor ?? '').trim().toUpperCase();
}

/** Etiqueta legible de una opción: "CODIGO - Nombre". */
export function etiquetaOpcion(opcion: CatalogoOpcionDto | undefined | null): string {
  if (!opcion) return '—';
  return `${opcion.codigo} - ${opcion.nombre}`;
}

/**
 * Descarga una plantilla CSV de referencia para la carga de opciones.
 * La API no expone importación masiva: el archivo es solo una guía de columnas.
 */
export function descargarPlantillaCatalogos(): void {
  const filas = [
    ['catalogo_codigo', 'opcion_padre_codigo', 'codigo', 'nombre', 'orden', 'por_defecto', 'activo'],
    ['PAIS', '', 'GT', 'Guatemala', '1', 'true', 'true'],
    ['DEPARTAMENTO', 'GT', 'GUA', 'Guatemala', '1', 'false', 'true'],
  ];

  const contenido = filas.map((fila) => fila.join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${contenido}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');

  enlace.href = url;
  enlace.download = 'plantilla-catalogos.csv';
  enlace.click();

  URL.revokeObjectURL(url);
}

/** Ordena catálogos por nombre y código, como el listado del backend. */
export function ordenarCatalogos(catalogos: CatalogoDto[]): CatalogoDto[] {
  return [...catalogos].sort(
    (a, b) => a.nombre.localeCompare(b.nombre) || a.codigo.localeCompare(b.codigo)
  );
}
