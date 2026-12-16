import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CustomIconComponent } from '../../../shared/components/custom-icon/custom-icon.component';
import { UpsertCatalogoOpcionComponent } from '../../components/upsert-catalogo-opcion/upsert-catalogo-opcion';
import {
  CatalogoDto,
  CatalogoOpcionDto,
  CreateCatalogoOpcionRequest,
} from '../../../../interfaces/catalogos';
import { CatalogoService } from '../../../../services/auth/catalogo.service';

/**
 * Adaptador del modal de opciones de un catálogo (`CatalogoOpcionesModal`).
 *
 * Reproduce la gestión de opciones de la página estática dentro del host de
 * modales del Frontend Dinámico: búsqueda, alta/edición con
 * `app-upsert-catalogo-opcion`, cambio de estado y eliminación con
 * confirmación en el mismo modal (equivalente a `isClosePrev: false`).
 */
@Component({
  selector: 'app-dynamic-ui-catalogo-opciones-modal',
  standalone: true,
  imports: [CustomIconComponent, UpsertCatalogoOpcionComponent],
  template: `
    <div class="space-y-3">
      <p class="text-xs text-primary-light truncate">{{ detalleCatalogo() }}</p>

      @if (formAbierto()) {
        <div class="rounded-lg border border-primary-light p-4 bg-hover/20">
          <div class="flex items-center justify-between mb-3">
            <h4 class="text-sm font-semibold text-primary-dark">{{ tituloFormulario() }}</h4>
            <button
              type="button"
              (click)="cerrarForm()"
              class="size-7 inline-flex justify-center items-center rounded-full bg-hover"
              aria-label="Cerrar formulario"
            >
              ✕
            </button>
          </div>
          <app-upsert-catalogo-opcion
            [opcion]="opcionEdit()"
            [nuevo]="nuevaOpcion()"
            [isLoading]="guardando()"
            [catalogo]="catalogo()"
            [opciones]="opciones()"
            [opcionesPadre]="opcionesPadre()"
            [nombreCatalogoPadre]="nombreCatalogoPadre()"
            [formKey]="formKey()"
            (save)="guardarOpcion($event)"
            (cancel)="cerrarForm()"
          />
        </div>
      } @else if (objetivoEliminacion(); as objetivo) {
        <div class="text-sm rounded-lg p-4 bg-danger/10 text-primary-dark" role="alert">
          ¿Está seguro de eliminar la opción
          <strong>{{ objetivo.nombre }}</strong>
          (<span class="font-mono">{{ objetivo.codigo }}</span>)?
          <p class="mt-2 text-xs text-primary-light">
            Se desactiva y se oculta del catálogo. El sistema rechazará la eliminación si
            conserva dependencias activas; en ese caso use el interruptor de estado para
            desactivarla.
          </p>
          <div class="mt-3 flex justify-end items-center gap-2">
            <button
              type="button"
              (click)="cancelarEliminar()"
              [disabled]="eliminando()"
              class="py-2 px-3 text-sm rounded-lg bg-white border border-primary-light disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              (click)="ejecutarEliminacion()"
              [disabled]="eliminando()"
              class="py-2 px-3 text-sm rounded-lg text-white bg-danger disabled:opacity-50"
            >
              Eliminar
            </button>
          </div>
        </div>
      }

      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="relative w-full sm:w-72">
          <input
            type="text"
            placeholder="Buscar opción por nombre o código..."
            [value]="busqueda()"
            (input)="busqueda.set($any($event.target).value)"
            class="w-full px-3 py-2 text-sm rounded border border-primary-light bg-white"
            aria-label="Buscar opción"
          />
        </div>
        <button
          type="button"
          (click)="abrirCrear()"
          [disabled]="formAbierto()"
          class="btn-hvc-primary px-4 py-2 text-sm rounded whitespace-nowrap disabled:opacity-50"
        >
          Nueva opción
        </button>
      </div>

      <div class="overflow-auto max-h-[55vh] border border-primary-light rounded">
        <table class="gc-table min-w-full text-left">
          <thead>
            <tr>
              <th class="gc-th w-20">Orden</th>
              <th class="gc-th gc-th--left">Opción padre</th>
              <th class="gc-th gc-th--left">Nombre</th>
              <th class="gc-th gc-th--left">Código</th>
              <th class="gc-th">Por defecto</th>
              <th class="gc-th">Activo</th>
              <th class="gc-th w-28">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @if (cargando()) {
              <tr>
                <td colspan="7" class="px-4 py-8 text-center text-primary-light">
                  Cargando opciones...
                </td>
              </tr>
            } @else if (opcionesFiltradas().length === 0) {
              <tr>
                <td colspan="7" class="px-4 py-8 text-center text-primary-light">
                  {{ opciones().length === 0
                    ? 'Este catálogo aún no tiene opciones'
                    : 'Ninguna opción coincide con la búsqueda' }}
                </td>
              </tr>
            } @else {
              @for (o of opcionesFiltradas(); track o.id) {
                <tr [class.opacity-60]="!o.activo">
                  <td class="px-2 py-2 text-center tabular-nums">{{ o.orden }}</td>
                  <td class="px-2 py-2 text-xs">{{ nombreOpcionPadre(o) }}</td>
                  <td class="px-2 py-2 font-medium">{{ o.nombre }}</td>
                  <td class="px-2 py-2 font-mono text-xs">{{ o.codigo }}</td>
                  <td class="px-2 py-2 text-center">
                    @if (o.porDefecto) {
                      <span class="inline-flex items-center rounded-full px-2 py-0.5 text-[0.7rem] font-medium bg-accent-gold/20 text-primary-dark">
                        Sí
                      </span>
                    } @else {
                      <span class="text-primary-light">—</span>
                    }
                  </td>
                  <td class="px-2 py-2 text-center">
                    <label class="relative inline-block w-9 h-5 cursor-pointer">
                      <input
                        type="checkbox"
                        class="peer sr-only"
                        [checked]="o.activo"
                        [attr.aria-label]="'Activo ' + o.nombre"
                        (change)="cambiarActivo(o, $any($event.target).checked)"
                      />
                      <span class="absolute inset-0 rounded-full transition-colors bg-gray-light peer-checked:bg-accent-gold peer-focus:outline-none peer-focus:ring-2 ring-primary"></span>
                      <span class="absolute top-0.5 left-0.5 size-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4"></span>
                    </label>
                  </td>
                  <td class="px-2 py-2 text-center whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button
                        type="button"
                        (click)="abrirEditar(o)"
                        class="px-2 py-1 rounded text-xs transition bg-primary text-white hover:opacity-90"
                        [attr.aria-label]="'Editar opción ' + o.nombre"
                        title="Editar opción"
                      >
                        <app-custom-icon name="square-pen" color="#ffffff" [size]="16" />
                      </button>
                      <button
                        type="button"
                        (click)="pedirEliminar(o)"
                        class="px-2 py-1 rounded text-xs transition bg-danger text-white hover:opacity-90"
                        [attr.aria-label]="'Eliminar opción ' + o.nombre"
                        title="Eliminar opción"
                      >
                        <app-custom-icon name="trash-2" color="#ffffff" [size]="16" />
                      </button>
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>

      <div class="flex justify-end items-center pt-1">
        <button
          type="button"
          (click)="cerrar()"
          class="px-4 py-2 text-sm rounded border border-primary-light bg-white"
        >
          Cerrar
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogoOpcionesModalComponent implements OnInit {
  private readonly catalogoService = inject(CatalogoService);

  catalogo = input<CatalogoDto | null>(null);
  cancel = output<void>();

  readonly opciones = signal<CatalogoOpcionDto[]>([]);
  readonly opcionesPadre = signal<CatalogoOpcionDto[]>([]);
  readonly busqueda = signal('');
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly eliminando = signal(false);

  readonly formAbierto = signal(false);
  readonly opcionEdit = signal<CatalogoOpcionDto | null>(null);
  readonly nuevaOpcion = signal(true);
  readonly formKey = signal(0);
  readonly objetivoEliminacion = signal<CatalogoOpcionDto | null>(null);

  readonly tituloFormulario = computed(() =>
    this.nuevaOpcion() ? 'Nueva opción' : 'Editar opción'
  );

  readonly nombreCatalogoPadre = computed(() => {
    const padre = this.catalogo()?.catalogoPadre;
    return padre ? `${padre.nombre} (${padre.codigo})` : '';
  });

  readonly detalleCatalogo = computed(() => {
    const c = this.catalogo();
    if (!c) return '';
    const modulo = c.funcionalidad?.modulo?.nombre || '—';
    const funcionalidad = c.funcionalidad?.nombre || '—';
    const padre = c.catalogoPadre
      ? `${c.catalogoPadre.nombre} (${c.catalogoPadre.codigo})`
      : 'Ninguno';
    return `${c.nombre} (${c.codigo}) · Módulo: ${modulo} > ${funcionalidad} | Catálogo padre: ${padre}`;
  });

  readonly opcionesFiltradas = computed<CatalogoOpcionDto[]>(() => {
    const term = this.normalizar(this.busqueda());
    const lista = [...this.opciones()].sort(
      (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)
    );
    if (!term) return lista;

    return lista.filter(
      (o) =>
        this.normalizar(o.codigo).includes(term) ||
        this.normalizar(o.nombre).includes(term) ||
        this.normalizar(this.nombreOpcionPadre(o)).includes(term)
    );
  });

  async ngOnInit(): Promise<void> {
    await this.cargarOpciones();
  }

  private async cargarOpciones(): Promise<void> {
    const catalogo = this.catalogo();
    if (!catalogo?.id) return;

    this.cargando.set(true);
    try {
      const resp = await this.catalogoService.getOpciones(catalogo.id, {
        todos: true,
      });
      if (resp?.success) this.opciones.set(resp.data ?? []);
      await this.cargarOpcionesPadre();
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarOpcionesPadre(): Promise<void> {
    const padreId = this.catalogo()?.catalogoPadreId;
    if (!padreId) {
      this.opcionesPadre.set([]);
      return;
    }

    const resp = await this.catalogoService.getOpciones(padreId, {
      todos: true,
      activo: true,
    });
    this.opcionesPadre.set(resp?.success ? (resp.data ?? []) : []);
  }

  nombreOpcionPadre(opcion: CatalogoOpcionDto): string {
    if (!opcion.opcionPadreId) return '—';
    const padre =
      opcion.opcionPadre ??
      this.opciones().find((o) => o.id === opcion.opcionPadreId) ??
      this.opcionesPadre().find((o) => o.id === opcion.opcionPadreId);
    return padre ? `${padre.codigo} - ${padre.nombre}` : '—';
  }

  abrirCrear(): void {
    if (!this.catalogo()) return;
    this.objetivoEliminacion.set(null);
    this.nuevaOpcion.set(true);
    this.opcionEdit.set(null);
    this.formKey.update((k) => k + 1);
    this.formAbierto.set(true);
  }

  abrirEditar(opcion: CatalogoOpcionDto): void {
    this.objetivoEliminacion.set(null);
    this.nuevaOpcion.set(false);
    this.opcionEdit.set({ ...opcion });

    // Si la opción conserva un padre inactivo, se inyecta para no perder el
    // vínculo al editar (el backend lo permite si la rama no cambia).
    const padre = opcion.opcionPadre;
    if (padre && !this.opcionesPadre().some((o) => o.id === padre.id)) {
      this.opcionesPadre.update((lista) => [...lista, padre]);
    }

    this.formKey.update((k) => k + 1);
    this.formAbierto.set(true);
  }

  cerrarForm(): void {
    this.formAbierto.set(false);
    this.opcionEdit.set(null);
  }

  async guardarOpcion(payload: CreateCatalogoOpcionRequest): Promise<void> {
    const catalogo = this.catalogo();
    if (!catalogo?.id) return;

    const esNueva = this.nuevaOpcion();
    const id = this.opcionEdit()?.id;
    if (!esNueva && !id) return;

    this.guardando.set(true);
    try {
      const resp = esNueva
        ? await this.catalogoService.createOpcion(catalogo.id, payload)
        : await this.catalogoService.updateOpcion(catalogo.id, id!, payload);

      if (resp?.success) {
        this.cerrarForm();
        await this.cargarOpciones();
      }
    } finally {
      this.guardando.set(false);
    }
  }

  async cambiarActivo(opcion: CatalogoOpcionDto, activo: boolean): Promise<void> {
    const catalogo = this.catalogo();
    if (!catalogo?.id || opcion.activo === activo) return;

    this.opciones.update((lista) =>
      lista.map((o) => (o.id === opcion.id ? { ...o, activo } : o))
    );

    const resp = await this.catalogoService.updateOpcion(catalogo.id, opcion.id, {
      activo,
    });
    if (!resp?.success) {
      this.opciones.update((lista) =>
        lista.map((o) => (o.id === opcion.id ? { ...o, activo: opcion.activo } : o))
      );
    }
  }

  pedirEliminar(opcion: CatalogoOpcionDto): void {
    this.formAbierto.set(false);
    this.opcionEdit.set(null);
    this.objetivoEliminacion.set(opcion);
  }

  cancelarEliminar(): void {
    this.objetivoEliminacion.set(null);
  }

  async ejecutarEliminacion(): Promise<void> {
    const catalogo = this.catalogo();
    const objetivo = this.objetivoEliminacion();
    if (!catalogo?.id || !objetivo) return;

    this.eliminando.set(true);
    try {
      const resp = await this.catalogoService.deleteOpcion(
        catalogo.id,
        objetivo.id
      );
      if (resp?.success) {
        this.objetivoEliminacion.set(null);
        await this.cargarOpciones();
      }
    } finally {
      this.eliminando.set(false);
    }
  }

  cerrar(): void {
    this.cancel.emit();
  }

  private normalizar(valor: string): string {
    return (valor || '').toLowerCase().trim();
  }
}
