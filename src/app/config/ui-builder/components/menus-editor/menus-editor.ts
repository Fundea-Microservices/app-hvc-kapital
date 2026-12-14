import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  BORRADOR_MENU,
  SolicitudEliminacion,
  SolicitudGuardado,
  UiMenuAdmin,
} from '../../models/ui-builder.models';

/**
 * CRUD de menús con la API existente (`/auth/menus`).
 *
 * `parentMenuId` y `orden` existen en la entidad pero no están expuestos por
 * `CreateMenuDto`/`UpdateMenuDto`, por lo que aquí solo se muestran en modo
 * lectura; la jerarquía se administra en `/dashboard/config/menus`.
 */
@Component({
  selector: 'app-menus-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './menus-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenusEditorComponent {
  private readonly fb = inject(FormBuilder);

  menus = input<UiMenuAdmin[]>([]);
  menuId = input<string | null>(null);
  puedeCrear = input(true);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  guardar = output<SolicitudGuardado>();
  eliminar = output<SolicitudEliminacion>();

  editandoId = signal<string | null>(null);

  readonly menuEditando = computed<UiMenuAdmin | null>(() => {
    const id = this.editandoId();
    return id ? this.menus().find((menu) => menu.id === id) ?? null : null;
  });

  readonly form = this.fb.nonNullable.group({
    label: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
    descripcion: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
    pathApp: ['', [Validators.required, Validators.maxLength(100)]],
    pathWeb: ['', [Validators.required, Validators.maxLength(100)]],
    icono: ['', [Validators.required, Validators.maxLength(80)]],
    color: ['black', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
    principal: [true],
    activo: [true],
  });

  constructor() {
    effect(() => {
      const id = this.menuId();
      this.editandoId.set(id);

      const menu = id ? this.menus().find((item) => item.id === id) ?? null : null;
      this.resetForm(menu);
    });
  }

  padreDe(menu: UiMenuAdmin): string {
    if (!menu.parentMenuId) return '—';
    return this.menus().find((item) => item.id === menu.parentMenuId)?.label ?? 'menú inexistente';
  }

  pantallaRuta(menu: UiMenuAdmin): string {
    return menu.pathWeb || 'sin ruta web';
  }

  nuevo(): void {
    this.editandoId.set(null);
    this.resetForm(null);
  }

  editar(menu: UiMenuAdmin): void {
    this.editandoId.set(menu.id);
    this.resetForm(menu);
  }

  enviar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const valor = this.form.getRawValue();
    const dto: Record<string, unknown> = {
      label: valor.label.trim(),
      descripcion: valor.descripcion.trim(),
      pathApp: valor.pathApp.trim(),
      pathWeb: valor.pathWeb.trim(),
      icono: valor.icono.trim(),
      color: valor.color.trim(),
      principal: valor.principal,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'menus',
      id: this.editandoId() ?? undefined,
      dto,
    });
  }

  pedirEliminar(menu: UiMenuAdmin): void {
    if (
      window.confirm(
        `Se eliminará el menú "${menu.label}".\n\n` +
          'Si tiene una pantalla dinámica asociada, el vínculo quedará huérfano.'
      )
    ) {
      this.eliminar.emit({ recurso: 'menus', id: menu.id });
    }
  }

  private resetForm(menu: UiMenuAdmin | null): void {
    const datos = menu ?? BORRADOR_MENU;
    this.form.reset(
      {
        label: datos.label,
        descripcion: datos.descripcion ?? '',
        pathApp: datos.pathApp ?? '',
        pathWeb: datos.pathWeb ?? '',
        icono: datos.icono,
        color: datos.color ?? 'black',
        principal: datos.principal,
        activo: datos.activo,
      },
      { emitEvent: false }
    );
  }
}
