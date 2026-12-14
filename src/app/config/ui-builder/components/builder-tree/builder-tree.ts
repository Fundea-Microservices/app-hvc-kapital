import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { UiMenuAdmin, UiPantallaAdmin } from '../../models/ui-builder.models';

interface NodoMenu {
  menu: UiMenuAdmin;
  hijos: NodoMenu[];
}

/** Árbol de menús (jerarquía por `parentMenuId`) con la pantalla de cada menú. */
@Component({
  selector: 'app-builder-tree',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './builder-tree.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuilderTreeComponent {
  menus = input<UiMenuAdmin[]>([]);
  pantallas = input<UiPantallaAdmin[]>([]);
  seleccionadaId = input<string | null>(null);

  seleccionarPantalla = output<string>();
  editarMenu = output<string>();
  nuevaPantalla = output<void>();

  readonly arbol = computed<NodoMenu[]>(() => {
    const menus = this.menus();
    const porId = new Map(menus.map((menu) => [menu.id, menu]));
    const hijos = new Map<string | null, UiMenuAdmin[]>();

    for (const menu of menus) {
      const padre = menu.parentMenuId && porId.has(menu.parentMenuId) ? menu.parentMenuId : null;
      const lista = hijos.get(padre) ?? [];
      lista.push(menu);
      hijos.set(padre, lista);
    }

    const construir = (padre: string | null, profundidad = 0): NodoMenu[] => {
      if (profundidad > 50) return [];

      return (hijos.get(padre) ?? [])
        .slice()
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.label.localeCompare(b.label))
        .map((menu) => ({
          menu,
          hijos: construir(menu.id, profundidad + 1),
        }));
    };

    return construir(null);
  });

  readonly pantallasSinMenu = computed<UiPantallaAdmin[]>(() =>
    this.pantallas().filter(
      (pantalla) => !pantalla.menuId || !this.menus().some((menu) => menu.id === pantalla.menuId)
    )
  );

  pantallaDe(menuId: string): UiPantallaAdmin | null {
    return this.pantallas().find((pantalla) => pantalla.menuId === menuId) ?? null;
  }

  seleccionar(id: string): void {
    this.seleccionarPantalla.emit(id);
  }

  menu(id: string): void {
    this.editarMenu.emit(id);
  }

  crear(): void {
    this.nuevaPantalla.emit();
  }
}
