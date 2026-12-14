import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  SolicitudEliminacion,
  SolicitudGuardado,
  UiIconoPermitido,
} from '../../models/ui-builder.models';

/** Whitelist `ui.UiIconoPermitido`: única fuente válida para pantallas y botones. */
@Component({
  selector: 'app-iconos-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './iconos-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconosEditorComponent {
  private readonly fb = inject(FormBuilder);

  iconos = input<UiIconoPermitido[]>([]);
  puedeCrear = input(true);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  guardar = output<SolicitudGuardado>();
  eliminar = output<SolicitudEliminacion>();

  busqueda = signal('');

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
  });

  readonly filtrados = computed<UiIconoPermitido[]>(() => {
    const termino = this.busqueda().trim().toLowerCase();
    if (!termino) return this.iconos();
    return this.iconos().filter((icono) => icono.nombre.includes(termino));
  });

  agregar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const nombre = this.form.controls.nombre.value.trim().toLowerCase();
    this.guardar.emit({ recurso: 'iconos', dto: { nombre, activo: true } });
    this.form.reset({ nombre: '' });
  }

  alternar(icono: UiIconoPermitido): void {
    this.guardar.emit({
      recurso: 'iconos',
      id: icono.nombre,
      dto: { activo: !icono.activo },
    });
  }

  pedirEliminar(icono: UiIconoPermitido): void {
    if (
      window.confirm(
        `Se eliminará el ícono "${icono.nombre}" de la whitelist.\n\n` +
          'El backend rechaza el borrado si está en uso.'
      )
    ) {
      this.eliminar.emit({ recurso: 'iconos', id: icono.nombre });
    }
  }
}
