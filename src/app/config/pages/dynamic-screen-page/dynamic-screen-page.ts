import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { ModalAutorizacionComponent } from '../../../auth/components/modal-autorizacion/modal-autorizacion';
import { DynamicScreenComponent } from '../../dynamic-ui/components/dynamic-screen/dynamic-screen';
import { DynamicUiModalHostComponent } from '../../dynamic-ui/components/dynamic-modal-host/dynamic-modal-host';
import {
  UiAccion,
  UiContextoAccionCliente,
  UiContextoModal,
  UiCuerpo,
  UiEventoAccion,
  UiEventoGuardarModal,
  UiFila,
  UiSolicitudModal,
} from '../../dynamic-ui/models/dynamic-ui.models';
import { DynamicUiRegistry } from '../../dynamic-ui/registry/dynamic-ui.registry';
import { DynamicUiService } from '../../dynamic-ui/services/dynamic-ui.service';
import { AutorizacionService } from '../../../../services/auth/autorizacion.service';
import { AuthService } from '../../../../services/auth/auth.service';

/**
 * Página demo/consumidora del shell dinámico.
 *
 * Ruta: `/dashboard/dinamico/:codigo` (por ejemplo
 * `/dashboard/dinamico/CONFIG_CATALOGOS`).
 *
 * Hospeda el modal de autorización (flujo 428), el host de modales
 * registrados (`DYNAMIC_UI_MODALES`) y resuelve las acciones de cliente que el
 * shell delega:
 *  1. Manejador registrado en `DYNAMIC_UI_MANEJADORES` (`manejadorCodigo`).
 *  2. `ABRIR_MODAL` → modal registrado en `DYNAMIC_UI_MODALES`.
 *  3. `NAVEGAR` → navegación con `Router`.
 *  4. Si nada aplica, informa que falta un manejador de cliente.
 */
@Component({
  selector: 'app-dynamic-screen-page',
  standalone: true,
  imports: [
    DynamicScreenComponent,
    DynamicUiModalHostComponent,
    ModalAutorizacionComponent,
  ],
  templateUrl: './dynamic-screen-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DynamicScreenPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);
  private readonly registry = inject(DynamicUiRegistry);
  private readonly uiService = inject(DynamicUiService);
  private readonly authService = inject(AuthService);

  private readonly pantallaDinamica = viewChild(DynamicScreenComponent);
  private readonly modalHost = viewChild(DynamicUiModalHostComponent);

  autorizacionService = inject(AutorizacionService);
  codigo = signal<string | null>(null);
  solicitudModal = signal<UiSolicitudModal | null>(null);

  ngOnInit(): void {
    const codigoRuta =
      this.route.snapshot.paramMap.get('codigo') ??
      (this.route.snapshot.data['codigoPantalla'] as string | undefined);
    this.codigo.set(codigoRuta ?? null);
  }

  // ── Dispatch de acciones de cliente ───────────────────────────────────────

  async alAccionDelegada(evento: UiEventoAccion): Promise<void> {
    const { accion, fila, cuerpo } = evento;
    const pantalla = this.pantallaDinamica()?.pantalla() ?? null;
    const filtros = this.pantallaDinamica()?.valoresFiltros() ?? {};

    const contexto: UiContextoAccionCliente = {
      accion,
      fila,
      cuerpo,
      pantalla,
      filtros,
      parametros: this.parametrosAccion(accion, fila, filtros),
      abrirModal: (codigo, opciones) =>
        this.abrirModal(codigo, {
          accion,
          fila: opciones?.fila ?? fila,
          cuerpo: opciones?.cuerpo ?? cuerpo,
          titulo: opciones?.titulo,
          datos: opciones?.datos,
        }),
      recargar: () => void this.pantallaDinamica()?.recargar(),
    };

    // 1. Manejador de cliente registrado por `manejadorCodigo`.
    const entradaManejador = this.registry.obtenerManejador(accion.manejadorCodigo);
    if (entradaManejador) {
      try {
        await entradaManejador.manejador(contexto);
      } catch (error: any) {
        const raw = error?.error?.message;
        this.toastr.error(
          Array.isArray(raw) ? raw.join('\n') : raw || 'No se pudo completar la acción.',
          'Error'
        );
      }
      return;
    }

    // 2. Apertura de modal registrado.
    if (accion.tipo === 'ABRIR_MODAL') {
      const codigoModal = accion.manejadorCodigo || accion.codigo;
      if (this.registry.obtenerModal(codigoModal)) {
        this.abrirModal(codigoModal, { accion, fila, cuerpo });
        return;
      }
    }

    // 3. Navegación declarativa.
    if (accion.tipo === 'NAVEGAR' && accion.endpoint) {
      const destino = this.interpolarTexto(accion.endpoint, fila, filtros).replace(/^\/+/, '');
      void this.router.navigateByUrl(
        destino.startsWith('dashboard') ? `/${destino}` : destino
      );
      return;
    }

    this.toastr.info(
      `La acción "${accion.codigo}" requiere un manejador de cliente` +
        `${accion.manejadorCodigo ? ` (${accion.manejadorCodigo})` : ''}` +
        `${fila ? ` para la fila ${fila['id'] ?? ''}` : ''}.`,
      'Acción de cliente'
    );
  }

  // ── Modales ───────────────────────────────────────────────────────────────

  private abrirModal(
    codigo: string,
    opciones: {
      accion?: UiAccion;
      fila?: UiFila;
      cuerpo?: UiCuerpo;
      titulo?: string;
      datos?: Record<string, unknown>;
    }
  ): void {
    const limpio = (codigo || '').trim();
    if (!limpio || !this.registry.obtenerModal(limpio)) {
      this.toastr.error(
        `No hay un modal registrado para "${limpio || '(sin código)'}".`,
        'Configuración inválida'
      );
      return;
    }

    const pantalla = this.pantallaDinamica()?.pantalla() ?? null;
    const filtros = this.pantallaDinamica()?.valoresFiltros() ?? {};
    const accion = opciones.accion ?? null;

    const contexto: UiContextoModal = {
      accion,
      fila: opciones.fila,
      cuerpo: opciones.cuerpo,
      pantalla,
      filtros,
      parametros: accion
        ? this.parametrosAccion(accion, opciones.fila, filtros)
        : {},
      datos: opciones.datos,
    };

    this.solicitudModal.set({
      codigo: limpio,
      titulo: opciones.titulo,
      contexto,
    });
  }

  cerrarModal(): void {
    this.solicitudModal.set(null);
  }

  async guardarModal(evento: UiEventoGuardarModal): Promise<void> {
    const { solicitud, valor } = evento;
    const accion = solicitud.contexto.accion;

    if (!accion) {
      this.cerrarModal();
      await this.pantallaDinamica()?.recargar();
      return;
    }

    this.modalHost()?.establecerCargando(true);
    try {
      await this.uiService.ejecutarAccion(
        accion,
        solicitud.contexto.fila,
        valor,
        solicitud.contexto.cuerpo?.campoIdFila
      );
      this.toastr.success(
        accion.descripcion || 'Acción ejecutada correctamente',
        'Éxito'
      );
      this.cerrarModal();
      this.refrescarTrasMenu(accion);
      await this.pantallaDinamica()?.recargar();
    } catch (error: any) {
      const manejado = this.autorizacionService.handleError428(error, {
        endpoint: this.uiService.rutaRelativaAccion(accion),
        metodoHttp: accion.metodoHttp || 'POST',
        body: valor,
        params: this.paramsAccion(
          accion,
          solicitud.contexto.fila,
          solicitud.contexto.cuerpo
        ),
        closeModal: () => this.cerrarModal(),
        onSuccess: () => {
          this.refrescarTrasMenu(accion);
          void this.pantallaDinamica()?.recargar();
        },
      });

      if (!manejado) {
        const raw = error?.error?.message;
        this.toastr.error(
          Array.isArray(raw) ? raw.join('\n') : raw || 'No se pudo guardar el registro.',
          'Error'
        );
      }
    } finally {
      this.modalHost()?.establecerCargando(false);
    }
  }

  /** Tras crear/editar menú, renueva el sidebar y la caché de configuración UI. */
  private refrescarTrasMenu(accion: UiAccion): void {
    if (!accion.endpoint?.includes('/auth/menus')) return;
    this.uiService.invalidarCache();
    void this.authService.refrescarAccesosActuales();
  }

  // ── Parámetros e interpolación ────────────────────────────────────────────

  private paramsAccion(
    accion: UiAccion,
    fila?: UiFila,
    cuerpo?: UiCuerpo
  ): Record<string, string> | undefined {
    if (!accion.endpoint?.includes(':id') || !fila) return undefined;

    const campo = (cuerpo?.campoIdFila || '').trim() || 'id';
    const id = fila[campo];
    return id ? { id: String(id) } : undefined;
  }

  private parametrosAccion(
    accion: UiAccion,
    fila: UiFila | undefined,
    filtros: Record<string, unknown>
  ): Record<string, unknown> {
    if (!accion.parametrosJson) return {};

    try {
      const crudo = JSON.parse(accion.parametrosJson);
      const resuelto = this.interpolarValor(crudo, fila, filtros);
      return resuelto && typeof resuelto === 'object' && !Array.isArray(resuelto)
        ? (resuelto as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  private interpolarTexto(
    texto: string,
    fila: UiFila | undefined,
    filtros: Record<string, unknown>
  ): string {
    return texto.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_match, ruta: string) => {
      const valor = this.leerRuta({ fila: fila ?? {}, filtros }, ruta);
      return valor === null || valor === undefined ? '' : String(valor);
    });
  }

  private interpolarValor(
    valor: unknown,
    fila: UiFila | undefined,
    filtros: Record<string, unknown>
  ): unknown {
    if (typeof valor === 'string') {
      return this.interpolarTexto(valor, fila, filtros);
    }

    if (Array.isArray(valor)) {
      return valor.map((item) => this.interpolarValor(item, fila, filtros));
    }

    if (valor && typeof valor === 'object') {
      const salida: Record<string, unknown> = {};
      for (const [clave, item] of Object.entries(
        valor as Record<string, unknown>
      )) {
        salida[clave] = this.interpolarValor(item, fila, filtros);
      }
      return salida;
    }

    return valor;
  }

  private leerRuta(origen: unknown, ruta: string): unknown {
    let actual: unknown = origen;
    for (const parte of ruta.split('.')) {
      if (actual === null || actual === undefined) return undefined;
      actual = (actual as Record<string, unknown>)[parte];
    }
    return actual;
  }
}
