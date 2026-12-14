import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  BORRADOR_PANTALLA,
  LAYOUTS_PANTALLA_UI,
  SolicitudEliminacion,
  SolicitudGuardado,
  TIPOS_PANTALLA_UI,
  UiIconoPermitido,
  UiMenuAdmin,
  UiPantallaAdmin,
} from '../../models/ui-builder.models';

/**
 * Editor de la entidad `UiPantalla`: datos base, layout, vínculo 1:1 con el
 * menú y banderas de presentación. Guarda por sección (POST/PATCH) y delega
 * el 428 a la página.
 */
@Component({
  selector: 'app-pantalla-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './pantalla-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PantallaEditorComponent {
  private readonly fb = inject(FormBuilder);

  pantalla = input<UiPantallaAdmin | null>(null);
  menus = input<UiMenuAdmin[]>([]);
  iconos = input<UiIconoPermitido[]>([]);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  guardar = output<SolicitudGuardado>();
  eliminar = output<SolicitudEliminacion>();
  /** Borrador vivo para la vista previa (sin persistir). */
  vistaPrevia = output<UiPantallaAdmin>();

  readonly tipos = TIPOS_PANTALLA_UI;
  readonly layouts = LAYOUTS_PANTALLA_UI;

  readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    tituloOverride: [''],
    tipo: ['GENERICA' as UiPantallaAdmin['tipo'], Validators.required],
    layout: ['CRUD_ESTANDAR' as UiPantallaAdmin['layout'], Validators.required],
    componenteCodigo: [''],
    iconoOverride: [''],
    menuId: [''],
    orden: [0],
    mostrarBreadcrumb: [true],
    mostrarEncabezado: [true],
    mostrarFiltros: [true],
    visible: [true],
    activo: [true],
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.vistaPrevia.emit(this.borrador()));

    effect(() => {
      const pantalla = this.pantalla();
      const datos = pantalla ?? BORRADOR_PANTALLA;
      this.form.reset(
        {
          codigo: datos.codigo,
          tituloOverride: datos.tituloOverride ?? '',
          tipo: datos.tipo,
          layout: datos.layout,
          componenteCodigo: datos.componenteCodigo ?? '',
          iconoOverride: datos.iconoOverride ?? '',
          menuId: datos.menuId ?? '',
          orden: datos.orden,
          mostrarBreadcrumb: datos.mostrarBreadcrumb,
          mostrarEncabezado: datos.mostrarEncabezado,
          mostrarFiltros: datos.mostrarFiltros,
          visible: datos.visible,
          activo: datos.activo,
        },
        { emitEvent: false }
      );
    });
  }

  get esNueva(): boolean {
    return !this.pantalla()?.id;
  }

  /** Pantalla construida con el formulario actual (para la vista previa). */
  borrador(): UiPantallaAdmin {
    const valor = this.form.getRawValue();
    const actual = this.pantalla();

    return {
      ...(actual ?? BORRADOR_PANTALLA),
      id: actual?.id ?? '',
      codigo: valor.codigo.trim().toUpperCase(),
      tituloOverride: valor.tituloOverride.trim() || null,
      tipo: valor.tipo,
      layout: valor.layout,
      componenteCodigo: valor.componenteCodigo.trim() || null,
      iconoOverride: valor.iconoOverride || null,
      menuId: valor.menuId || null,
      orden: Number(valor.orden) || 0,
      mostrarBreadcrumb: valor.mostrarBreadcrumb,
      mostrarEncabezado: valor.mostrarEncabezado,
      mostrarFiltros: valor.mostrarFiltros,
      visible: valor.visible,
      activo: valor.activo,
    };
  }

  enviar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const valor = this.form.getRawValue();
    const dto: Record<string, unknown> = {
      codigo: valor.codigo.trim().toUpperCase(),
      tituloOverride: valor.tituloOverride.trim() || null,
      tipo: valor.tipo,
      layout: valor.layout,
      componenteCodigo:
        valor.tipo === 'ESPECIAL' ? valor.componenteCodigo.trim() || null : null,
      iconoOverride: valor.iconoOverride || null,
      menuId: valor.menuId || null,
      orden: Number(valor.orden) || 0,
      mostrarBreadcrumb: valor.mostrarBreadcrumb,
      mostrarEncabezado: valor.mostrarEncabezado,
      mostrarFiltros: valor.mostrarFiltros,
      visible: valor.visible,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'pantallas',
      id: this.pantalla()?.id || undefined,
      dto,
    });
  }

  pedirEliminar(): void {
    const pantalla = this.pantalla();
    if (!pantalla?.id) return;

    const confirmado = window.confirm(
      `Se eliminará (lógicamente) la pantalla "${pantalla.codigo}".\n\n` +
        'Debe estar sin botones, filtros ni cuerpos dependientes.'
    );

    if (confirmado) {
      this.eliminar.emit({ recurso: 'pantallas', id: pantalla.id });
    }
  }

  verVista(): void {
    const codigo = this.pantalla()?.codigo;
    if (!codigo) return;

    window.open(`/dashboard/dinamico/${encodeURIComponent(codigo)}`, '_blank');
  }
}
