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
import { UpsertCatalogoComponent } from '../../components/upsert-catalogo/upsert-catalogo';
import { CatalogoDto, CreateCatalogoRequest } from '../../../../interfaces/catalogos';
import { IConfigFuncionalidad, IConfigModulo } from '../../../../interfaces/config';
import { CatalogoService } from '../../../../services/auth/catalogo.service';
import { ConfigModuloService } from '../../../../services/auth/config-modulo.service';
import { ConfigFuncionalidadService } from '../../../../services/auth/config-funcionalidad.service';

/**
 * Adaptador del modal de catálogo para el Frontend Dinámico (`CatalogoFormModal`).
 *
 * El formulario estático (`app-upsert-catalogo`) recibe los catálogos de apoyo
 * desde la página; aquí se cargan al montar el modal: módulos, funcionalidades,
 * catálogos padre disponibles y el número de opciones registradas del catálogo
 * editado (bloquea el cambio de padre si ya tiene opciones).
 */
@Component({
  selector: 'app-dynamic-ui-catalogo-form-modal',
  standalone: true,
  imports: [UpsertCatalogoComponent],
  template: `
    <app-upsert-catalogo
      [catalogo]="catalogo()"
      [nuevo]="nuevo()"
      [isLoading]="isLoading()"
      [modulos]="modulos()"
      [funcionalidades]="funcionalidades()"
      [catalogosPadre]="catalogosPadre()"
      [opcionesRegistradas]="opcionesRegistradas()"
      (save)="save.emit($event)"
      (cancel)="cancel.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogoFormModalComponent implements OnInit {
  private readonly catalogoService = inject(CatalogoService);
  private readonly moduloService = inject(ConfigModuloService);
  private readonly funcionalidadService = inject(ConfigFuncionalidadService);

  /** Catálogo a editar; `null` cuando se crea uno nuevo. */
  catalogo = input<CatalogoDto | null>(null);
  nuevo = input<boolean>(true);
  isLoading = input<boolean>(false);

  save = output<CreateCatalogoRequest>();
  cancel = output<void>();

  readonly modulos = signal<IConfigModulo[]>([]);
  readonly funcionalidades = signal<IConfigFuncionalidad[]>([]);
  readonly opcionesRegistradas = signal(0);

  private readonly todosCatalogos = signal<CatalogoDto[]>([]);

  /** Catálogos activos que pueden actuar como padre (raíces, sin el propio). */
  readonly catalogosPadre = computed<CatalogoDto[]>(() => {
    const todos = this.todosCatalogos();
    const editado = this.catalogo();
    if (!editado) return todos.filter((c) => c.activo);

    const prohibidos = this.descendientes(editado.id, todos);
    prohibidos.add(editado.id);
    return todos.filter((c) => c.activo && !prohibidos.has(c.id));
  });

  async ngOnInit(): Promise<void> {
    const [mods, funcs, cats] = await Promise.all([
      this.moduloService.getModulos({ todos: true }),
      this.funcionalidadService.getFuncionalidades({ todos: true }),
      this.catalogoService.getCatalogos({ todos: true }),
    ]);

    if (mods?.success) this.modulos.set(mods.data ?? []);
    if (funcs?.success) this.funcionalidades.set(funcs.data ?? []);
    if (cats?.success) this.todosCatalogos.set(cats.data ?? []);

    const editado = this.catalogo();
    if (editado?.id) {
      const resp = await this.catalogoService.getOpciones(editado.id, {
        page: 1,
        limit: 1,
      });
      if (resp?.success) {
        this.opcionesRegistradas.set(Number(resp.metadata?.total ?? 0));
      }
    }
  }

  private descendientes(catalogoId: string, catalogos: CatalogoDto[]): Set<string> {
    const resultado = new Set<string>();
    const pendientes = [catalogoId];

    while (pendientes.length) {
      const actual = pendientes.pop()!;
      for (const hijo of catalogos) {
        if (hijo.catalogoPadreId === actual && !resultado.has(hijo.id)) {
          resultado.add(hijo.id);
          pendientes.push(hijo.id);
        }
      }
    }

    return resultado;
  }
}
