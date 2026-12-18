import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { authInterceptor } from './auth/interceptors/auth-interceptor';
import {
  DYNAMIC_UI_COMPONENTES,
  DYNAMIC_UI_MANEJADORES,
  DYNAMIC_UI_MODALES,
} from './config/dynamic-ui/registry/dynamic-ui.registry';
import { UiContextoModal } from './config/dynamic-ui/models/dynamic-ui.models';
import { CatalogoFormModalComponent } from './config/dynamic-ui/modales/catalogo-form-modal';
import { CatalogoOpcionesModalComponent } from './config/dynamic-ui/modales/catalogo-opciones-modal';
import {
  SedeFormModalComponent,
  RolFormModalComponent,
  PermisoFormModalComponent,
  ConfigFormModalComponent,
  UsuarioFormModalComponent,
  ResetClaveModalComponent,
} from './config/dynamic-ui/modales/fase3-modales';
import { DYNAMIC_UI_MANEJADORES_CATALOGOS } from './config/dynamic-ui/manejadores/catalogos.manejadores';
import {
  MenuFormModalComponent,
  CarouselPreviewModalComponent,
} from './config/dynamic-ui/modales/fase4-modales';
import { BitacoraJsonComponent } from './config/dynamic-ui/especiales/bitacora-json.component';
import { CarouselListaComponent } from './config/dynamic-ui/especiales/carousel-lista.component';
import { MenusTabsComponent } from './config/dynamic-ui/especiales/menus-tabs.component';
import PermisosRolPageComponent from './auth/pages/permisos-rol-page/permisos-rol-page';
import PermisosUsuarioPageComponent from './auth/pages/permisos-usuario-page/permisos-usuario-page';
import ModulosFuncionalidadesPageComponent from './config/pages/modulos-funcionalidades-page/modulos-funcionalidades-page';
import EstructuraOrganizacionalPageComponent from './config/pages/estructura-organizacional-page/estructura-organizacional-page';
import AccesoPageComponent from './auth/pages/acceso-page/acceso-page';
import ConfigGeneralPageComponent from './auth/pages/config-general-page/config-general-page';

import { routes } from './app.routes';

/**
 * Interpreta `principal` de `parametrosJson` de la acción (`ABRIR_MENU` / `ABRIR_SUBMENU`).
 * Sin valor se asume menú principal.
 */
function esMenuPrincipalDe(valor: unknown): boolean {
  if (valor === undefined || valor === null || valor === '') return true;
  if (typeof valor === 'boolean') return valor;
  return String(valor).toLowerCase() !== 'false' && String(valor) !== '0';
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])), // ✅ Configuración de HttpClient
    provideAnimations(), // ✅ Para ngx-toastr
    // Frontend Dinámico: modales registrados por `manejadorCodigo`.
    {
      provide: DYNAMIC_UI_MODALES,
      useValue: [
        {
          codigo: 'CatalogoFormModal',
          componente: CatalogoFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.fila ? 'Editar catálogo' : 'Nuevo catálogo',
          inputs: (contexto: UiContextoModal) => ({
            catalogo: contexto.fila ?? null,
            nuevo: !contexto.fila,
          }),
          anchoClase: 'sm:max-w-xl',
        },
        {
          codigo: 'CatalogoOpcionesModal',
          componente: CatalogoOpcionesModalComponent,
          titulo: () => 'Opciones del catálogo',
          inputs: (contexto: UiContextoModal) => ({
            catalogo: contexto.fila ?? null,
          }),
          anchoClase: 'sm:max-w-4xl',
        },
        {
          codigo: 'MODAL_SEDE',
          componente: SedeFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.fila ? 'Editar sede' : 'Nueva sede',
          inputs: (contexto: UiContextoModal) => ({
            sede: contexto.fila ?? null,
            nuevo: !contexto.fila,
          }),
          anchoClase: 'sm:max-w-xl',
        },
        {
          codigo: 'MODAL_ROL',
          componente: RolFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.fila ? 'Editar rol' : 'Nuevo rol',
          inputs: (contexto: UiContextoModal) => ({
            rol: contexto.fila ?? null,
          }),
          anchoClase: 'sm:max-w-lg',
        },
        {
          codigo: 'MODAL_PERMISO',
          componente: PermisoFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.fila ? 'Editar permiso' : 'Nuevo permiso',
          inputs: (contexto: UiContextoModal) => ({
            permiso: contexto.fila ?? null,
          }),
          anchoClase: 'sm:max-w-lg',
        },
        {
          codigo: 'MODAL_CONFIG',
          componente: ConfigFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.fila ? 'Editar configuración' : 'Crear configuración',
          inputs: (contexto: UiContextoModal) => ({
            config: contexto.fila ?? null,
          }),
          anchoClase: 'sm:max-w-xl',
        },
        {
          codigo: 'MODAL_USUARIO',
          componente: UsuarioFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.fila ? 'Editar usuario' : 'Nuevo usuario',
          inputs: (contexto: UiContextoModal) => ({
            usuario: contexto.fila ?? null,
          }),
          anchoClase: 'sm:max-w-2xl',
        },
        {
          codigo: 'MODAL_RESET_CLAVE',
          componente: ResetClaveModalComponent,
          titulo: () => 'Restablecer contraseña',
          inputs: (contexto: UiContextoModal) => ({
            usuario: contexto.fila ?? null,
          }),
          anchoClase: 'sm:max-w-sm',
        },
        {
          codigo: 'MODAL_MENU',
          componente: MenuFormModalComponent,
          titulo: (contexto: UiContextoModal) =>
            contexto.datos?.['nuevo'] === false || contexto.fila
              ? 'Editar menú'
              : 'Crear menú',
          inputs: (contexto: UiContextoModal) => ({
            menu: contexto.fila ?? null,
            nuevo: !contexto.fila,
            esMenuPrincipal: esMenuPrincipalDe(contexto.parametros?.['principal']),
            parentMenus: [],
            key: contexto.datos?.['key'] ?? 0,
          }),
          anchoClase: 'sm:max-w-lg',
        },
        {
          codigo: 'CARRUSEL_PREVIEW',
          componente: CarouselPreviewModalComponent,
          titulo: () => 'Vista previa del carrusel',
          inputs: () => ({}),
          anchoClase: 'sm:max-w-3xl',
        },
      ],
    },
    // Frontend Dinámico: componentes especiales (Fase 4).
    {
      provide: DYNAMIC_UI_COMPONENTES,
      useValue: [
        { codigo: 'BITACORA_JSON', componente: BitacoraJsonComponent },
        { codigo: 'CARRUSEL_LISTA', componente: CarouselListaComponent },
        { codigo: 'MATRIZ_PERMISOS_ROL', componente: PermisosRolPageComponent },
        { codigo: 'MATRIZ_PERMISOS_USUARIO', componente: PermisosUsuarioPageComponent },
        { codigo: 'MODULOS_DOS_PANELES', componente: ModulosFuncionalidadesPageComponent },
        { codigo: 'ORGANIGRAMA', componente: EstructuraOrganizacionalPageComponent },
        { codigo: 'ASIGNACION_ACCESOS', componente: AccesoPageComponent },
        { codigo: 'CONFIG_GENERAL_FORM', componente: ConfigGeneralPageComponent },
        { codigo: 'MENUS_TABS', componente: MenusTabsComponent },
      ],
    },
    // Frontend Dinámico: acciones de cliente (descargas, etc.).
    {
      provide: DYNAMIC_UI_MANEJADORES,
      useValue: DYNAMIC_UI_MANEJADORES_CATALOGOS,
    },
  ]
};
