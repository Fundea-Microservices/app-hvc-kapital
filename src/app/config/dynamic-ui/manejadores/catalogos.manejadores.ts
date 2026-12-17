import { DynamicUiManejadorEntry } from '../registry/dynamic-ui.registry';
import { descargarPlantillaCatalogos } from '../../utils/catalogo.utils';

/** Manejadores de acciones de cliente del piloto de Catálogos. */
export const DYNAMIC_UI_MANEJADORES_CATALOGOS: DynamicUiManejadorEntry[] = [
  {
    codigo: 'DESCARGAR_PLANTILLA_CATALOGOS',
    manejador: () => descargarPlantillaCatalogos(),
  },
];
