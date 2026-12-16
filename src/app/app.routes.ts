import { Routes } from '@angular/router';
import { environment } from '../environments/environment';
import { AuthGuard } from '../services/auth/guards/auth-guard';
import { AccessGuard } from '../services/auth/guards/access-guard';
import { pantallaDinamicaDisponible } from './config/dynamic-ui/routing/pantalla-dinamica.guard';

/**
 * En modo `'dinamico'` las pantallas migradas solo se resuelven con el shell
 * dinámico: no se registran las rutas estáticas de respaldo. Con
 * `'hibrido'` o `'estatico'` se conservan como fallback/rollback.
 */
const modoUiDinamica = environment.uiDinamica?.modo ?? 'estatico';

const respaldosEstaticos: Routes =
    modoUiDinamica === 'dinamico'
        ? []
        : [
              {
                  path: 'menus',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/menu-page/menu-page'),
              },
              {
                  path: 'accesos',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/acceso-page/acceso-page'),
              },
              {
                  path: 'general',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/configuraciones-page/configuraciones-page'),
              },
              {
                  path: 'configuracion-general',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/config-general-page/config-general-page'),
              },
              {
                  path: 'modulos-funcionalidades',
                  pathMatch: 'full',
                  loadComponent: () => import('./config/pages/modulos-funcionalidades-page/modulos-funcionalidades-page'),
              },
              {
                  path: 'catalogos',
                  pathMatch: 'full',
                  loadComponent: () => import('./config/pages/catalogos-page/catalogos-page'),
              },
              {
                  path: 'estructura-organizacional',
                  pathMatch: 'full',
                  loadComponent: () => import('./config/pages/estructura-organizacional-page/estructura-organizacional-page'),
              },
              {
                  path: 'roles',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/rol-page/rol-page'),
              },
              {
                  path: 'puestos',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/puesto-page/puesto-page'),
              },
              {
                  path: 'permisos',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/permiso-page/permiso-page'),
              },
              {
                  path: 'permisos-rol',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/permisos-rol-page/permisos-rol-page'),
              },
              {
                  path: 'permisos-usuario',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/permisos-usuario-page/permisos-usuario-page'),
              },
              {
                  path: 'sedes',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/sucursal-page/sucursal-page'),
              },
              {
                  path: 'usuarios',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/usuarios-page/usuarios-page'),
              },
              {
                  path: 'bitacora',
                  pathMatch: 'full',
                  loadComponent: () => import('./auth/pages/bitacora-page/bitacora-page'),
              },
              {
                  path: 'carousel',
                  pathMatch: 'full',
                  loadComponent: () => import('./config/pages/carousel-page/carousel-page'),
              },
          ];

export const routes: Routes = [
    {
        path: '',
        loadComponent: () => import('./auth/pages/login/login'),
    },
    {
        path: 'login',
        loadComponent: () => import('./auth/pages/login/login'),
    },
    {
        path: 'test',
        loadComponent: () => import('./test/pages/test-page/test-page'),
    },
    {
        path: 'dashboard',
        loadComponent: () => import('./dashboard/pages/dashboard-page/dashboard-page'),
        canActivate: [AuthGuard],
        children: [
            {
                path: '',
                loadComponent: () => import('./shared/pages/home-page/home-page'),
            },
            {
                path: 'test',
                loadComponent: () => import('./test/pages/test-page/test-page'),
            },
            {
                path: 'mi-perfil',
                loadComponent: () => import('./auth/pages/mi-perfil-page/mi-perfil-page'),
            },
            {
                path: 'dinamico/:codigo',
                loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
            },
            {
                path: 'config',
                canActivate: [AccessGuard],
                children: [
                    {
                        // Requiere acceso al menú /config/ui-builder (AccessGuard)
                        // y además el permiso UI_CONFIG_LEER dentro de la vista.
                        path: 'ui-builder',
                        loadComponent: () => import('./config/ui-builder/ui-builder-page'),
                    },
                    {
                        path: 'menus',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_MENUS')],
                        data: { codigoPantalla: 'CONFIG_MENUS' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'accesos',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_ACCESOS')],
                        data: { codigoPantalla: 'CONFIG_ACCESOS' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'general',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_CONFIGURACIONES')],
                        data: { codigoPantalla: 'CONFIG_CONFIGURACIONES' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'configuracion-general',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_GENERAL')],
                        data: { codigoPantalla: 'CONFIG_GENERAL' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'modulos-funcionalidades',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_MODULOS_FUNCIONALIDADES')],
                        data: { codigoPantalla: 'CONFIG_MODULOS_FUNCIONALIDADES' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'catalogos',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_CATALOGOS')],
                        data: { codigoPantalla: 'CONFIG_CATALOGOS' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'estructura-organizacional',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_ESTRUCTURA_ORGANIZACIONAL')],
                        data: { codigoPantalla: 'CONFIG_ESTRUCTURA_ORGANIZACIONAL' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'roles',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_ROLES')],
                        data: { codigoPantalla: 'CONFIG_ROLES' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'puestos',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_PUESTOS')],
                        data: { codigoPantalla: 'CONFIG_PUESTOS' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'permisos',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_PERMISOS')],
                        data: { codigoPantalla: 'CONFIG_PERMISOS' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'permisos-rol',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_PERMISOS_ROL')],
                        data: { codigoPantalla: 'CONFIG_PERMISOS_ROL' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'permisos-usuario',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_PERMISOS_USUARIO')],
                        data: { codigoPantalla: 'CONFIG_PERMISOS_USUARIO' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'sucursales',
                        redirectTo: 'sedes',
                        pathMatch: 'full',
                    },
                    {
                        path: 'sedes',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_SEDES')],
                        data: { codigoPantalla: 'CONFIG_SEDES' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'usuarios',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_USUARIOS')],
                        data: { codigoPantalla: 'CONFIG_USUARIOS' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'bitacora',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_BITACORA')],
                        data: { codigoPantalla: 'CONFIG_BITACORA' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    {
                        path: 'carousel',
                        canMatch: [pantallaDinamicaDisponible('CONFIG_CARRUSEL')],
                        data: { codigoPantalla: 'CONFIG_CARRUSEL' },
                        loadComponent: () => import('./config/pages/dynamic-screen-page/dynamic-screen-page'),
                    },
                    ...respaldosEstaticos,
                    {
                        path: 'carousel/nuevo',
                        loadComponent: () => import('./config/pages/carousel-upsert-page/carousel-upsert-page'),
                    },
                    {
                        path: 'carousel/editar/:id',
                        loadComponent: () => import('./config/pages/carousel-upsert-page/carousel-upsert-page'),
                    },
                ],
            },
        ],
    },
    {
        path: '404',
        loadComponent: () => import('./shared/pages/404-page/404-page'),
    },
    {
        path: '401',
        loadComponent: () => import('./shared/pages/401-page/401-page'),
    },
    {
        path: '**',
        loadComponent: () => import('./shared/pages/404-page/404-page'),
    },
];
