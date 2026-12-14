import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { DynamicUiRegistry } from '../../registry/dynamic-ui.registry';
import { UiCuerpo } from '../../models/dynamic-ui.models';

/**
 * Host de cuerpos `COMPONENTE` y pantallas `ESPECIAL`.
 *
 * Resuelve `cuerpo.componenteCodigo` contra `DynamicUiRegistry` y lo renderiza
 * pasándole un input `cuerpo`. Si el código no está registrado, muestra un
 * aviso en lugar de romper la pantalla.
 */
@Component({
  selector: 'app-dynamic-body-host',
  standalone: true,
  imports: [NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (componente(); as comp) {
      <div class="ding-body-host">
        <ng-container *ngComponentOutlet="comp; inputs: inputsComponente()" />
      </div>
    } @else {
      <div class="m-4 rounded-lg border border-dashed border-primary-light p-6 text-sm text-primary-dark">
        <p class="font-semibold">Vista especial no registrada</p>
        <p class="text-primary-light mt-1">
          No hay un componente registrado para
          <span class="font-mono">{{ cuerpo().componenteCodigo || '(sin componenteCodigo)' }}</span>.
          Regístralo con <span class="font-mono">DynamicUiRegistry.registrar(codigo, componente)</span>.
        </p>
      </div>
    }
  `,
})
export class DynamicBodyHostComponent {
  private readonly registry = inject(DynamicUiRegistry);

  cuerpo = input.required<UiCuerpo>();

  readonly componente = computed(() =>
    this.registry.obtener(this.cuerpo().componenteCodigo)
  );

  readonly inputsComponente = computed<Record<string, unknown>>(() => ({
    cuerpo: this.cuerpo(),
  }));
}
