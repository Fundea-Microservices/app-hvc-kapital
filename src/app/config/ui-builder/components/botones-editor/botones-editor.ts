import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { merge } from 'rxjs';
import { UiAccion, UiBoton } from '../../../dynamic-ui/models/dynamic-ui.models';
import {
  AMBITOS_BOTON_UI,
  METODOS_HTTP_UI,
  SolicitudEliminacion,
  SolicitudGuardado,
  TIPOS_ACCION_UI,
  UiIconoPermitido,
  UiPermisoAdmin,
  VARIANTES_BOTON_UI,
} from '../../models/ui-builder.models';

type ModoEditor = 'ninguno' | 'boton' | 'accion';

/** Editor de botones (CABECERA/FILA/MODAL) y de las acciones que ejecutan. */
@Component({
  selector: 'app-botones-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './botones-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BotonesEditorComponent {
  private readonly fb = inject(FormBuilder);

  pantallaId = input<string>('');
  botones = input<UiBoton[]>([]);
  acciones = input<UiAccion[]>([]);
  iconos = input<UiIconoPermitido[]>([]);
  permisos = input<UiPermisoAdmin[]>([]);
  puedeCrear = input(true);
  puedeEditar = input(true);
  puedeEliminar = input(true);
  ocupado = input(false);

  guardar = output<SolicitudGuardado>();
  eliminar = output<SolicitudEliminacion>();
  /** Botones con el borrador del formulario aplicado. */
  vistaPrevia = output<UiBoton[]>();

  readonly variantes = VARIANTES_BOTON_UI;
  readonly ambitos = AMBITOS_BOTON_UI;
  readonly tiposAccion = TIPOS_ACCION_UI;
  readonly metodos = METODOS_HTTP_UI;

  modo = signal<ModoEditor>('ninguno');
  botonEdit = signal<UiBoton | null>(null);
  accionEdit = signal<UiAccion | null>(null);

  readonly formBoton = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    etiqueta: ['', Validators.required],
    icono: [''],
    variante: ['PRIMARY' as UiBoton['variante'], Validators.required],
    ambito: ['CABECERA' as UiBoton['ambito'], Validators.required],
    orden: [0],
    accionId: ['', Validators.required],
    permisoId: [''],
    tooltip: [''],
    visibleSiCampo: [''],
    visibleSiOperador: [''],
    visibleSiValor: [''],
    soloEscritorio: [false],
    visible: [true],
    activo: [true],
  });

  readonly formAccion = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    descripcion: [''],
    tipo: ['EJECUTAR_ENDPOINT' as UiAccion['tipo'], Validators.required],
    ejecucion: ['SERVIDOR' as UiAccion['ejecucion'], Validators.required],
    endpoint: [''],
    metodoHttp: ['' as '' | (typeof METODOS_HTTP_UI)[number]],
    parametrosJson: [''],
    requiereConfirmacion: [false],
    confirmacionTitulo: [''],
    confirmacionTexto: [''],
    activo: [true],
  });

  readonly requiereEndpoint = computed(() => {
    const tipo = this.formAccion.controls.tipo.value;
    return (
      this.formAccion.controls.ejecucion.value === 'SERVIDOR' ||
      ['EJECUTAR_ENDPOINT', 'ALTERNAR_ESTADO', 'CONFIRMAR_ELIMINACION'].includes(tipo)
    );
  });

  get jsonInvalido(): boolean {
    const texto = this.formAccion.controls.parametrosJson.value.trim();
    if (!texto) return false;

    try {
      JSON.parse(texto);
      return false;
    } catch {
      return true;
    }
  }

  constructor() {
    merge(this.formBoton.valueChanges, this.formAccion.valueChanges)
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.vistaPrevia.emit(this.borradores()));

    effect(() => {
      const pantallaId = this.pantallaId();
      void pantallaId;

      this.cerrarEditor();
      this.formBoton.reset();
      this.formAccion.reset();
    });
  }

  /** Lista de botones con el borrador en curso (para la vista previa). */
  borradores(): UiBoton[] {
    const lista = this.botones();
    if (this.modo() !== 'boton') return lista;

    const valor = this.formBoton.getRawValue();
    if (!valor.codigo.trim() && !valor.etiqueta.trim()) return lista;

    const id = this.botonEdit()?.id ?? 'borrador-boton';

    const borrador: UiBoton = {
      id,
      pantallaId: this.pantallaId(),
      codigo: valor.codigo.trim().toUpperCase() || 'BORRADOR',
      etiqueta: valor.etiqueta.trim() || 'Botón sin etiqueta',
      icono: valor.icono || null,
      variante: valor.variante,
      ambito: valor.ambito,
      orden: Number(valor.orden) || 0,
      accionId: valor.accionId,
      permisoId: valor.permisoId || null,
      tooltip: valor.tooltip.trim() || null,
      visibleSiCampo: valor.visibleSiCampo.trim() || null,
      visibleSiOperador: (valor.visibleSiOperador || null) as UiBoton['visibleSiOperador'],
      visibleSiValor: valor.visibleSiValor.trim() || null,
      soloEscritorio: valor.soloEscritorio,
      visible: valor.visible,
      activo: valor.activo,
    };

    return [...lista.filter((boton) => boton.id !== id), borrador];
  }

  accionDe(boton: UiBoton): UiAccion | null {
    return this.acciones().find((accion) => accion.id === boton.accionId) ?? null;
  }

  codigoPermiso(permisoId: string | null): string {
    if (!permisoId) return 'Sin permiso';
    return this.permisos().find((permiso) => permiso.id === permisoId)?.codigo ?? permisoId;
  }

  botonesDe(ambito: UiBoton['ambito']): UiBoton[] {
    return this.botones()
      .filter((boton) => boton.ambito === ambito)
      .sort((a, b) => a.orden - b.orden);
  }

  nuevoBoton(): void {
    this.modo.set('boton');
    this.botonEdit.set(null);
    this.formBoton.reset({
      codigo: '',
      etiqueta: '',
      icono: '',
      variante: 'PRIMARY',
      ambito: 'CABECERA',
      orden: this.botones().length + 1,
      accionId: this.acciones()[0]?.id ?? '',
      permisoId: '',
      tooltip: '',
      visibleSiCampo: '',
      visibleSiOperador: '',
      visibleSiValor: '',
      soloEscritorio: false,
      visible: true,
      activo: true,
    });
  }

  editarBoton(boton: UiBoton): void {
    this.modo.set('boton');
    this.botonEdit.set(boton);
    this.formBoton.reset({
      codigo: boton.codigo,
      etiqueta: boton.etiqueta,
      icono: boton.icono ?? '',
      variante: boton.variante,
      ambito: boton.ambito,
      orden: boton.orden,
      accionId: boton.accionId,
      permisoId: boton.permisoId ?? '',
      tooltip: boton.tooltip ?? '',
      visibleSiCampo: boton.visibleSiCampo ?? '',
      visibleSiOperador: boton.visibleSiOperador ?? '',
      visibleSiValor: boton.visibleSiValor ?? '',
      soloEscritorio: boton.soloEscritorio,
      visible: boton.visible,
      activo: boton.activo,
    });
  }

  guardarBoton(): void {
    if (this.formBoton.invalid) {
      this.formBoton.markAllAsTouched();
      return;
    }

    const valor = this.formBoton.getRawValue();
    const dto: Record<string, unknown> = {
      pantallaId: this.pantallaId(),
      codigo: valor.codigo.trim().toUpperCase(),
      etiqueta: valor.etiqueta.trim(),
      icono: valor.icono || null,
      variante: valor.variante,
      ambito: valor.ambito,
      orden: Number(valor.orden) || 0,
      accionId: valor.accionId,
      permisoId: valor.permisoId || null,
      tooltip: valor.tooltip.trim() || null,
      visibleSiCampo: valor.visibleSiCampo.trim() || null,
      visibleSiOperador: valor.visibleSiOperador || null,
      visibleSiValor: valor.visibleSiValor.trim() || null,
      soloEscritorio: valor.soloEscritorio,
      visible: valor.visible,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'botones',
      id: this.botonEdit()?.id,
      dto,
    });
  }

  pedirEliminarBoton(boton: UiBoton): void {
    if (window.confirm(`Se eliminará (lógicamente) el botón "${boton.codigo}".`)) {
      this.eliminar.emit({ recurso: 'botones', id: boton.id });
    }
  }

  nuevaAccion(): void {
    this.modo.set('accion');
    this.accionEdit.set(null);
    this.formAccion.reset({
      codigo: '',
      descripcion: '',
      tipo: 'EJECUTAR_ENDPOINT',
      ejecucion: 'SERVIDOR',
      endpoint: '/v1/',
      metodoHttp: 'POST',
      parametrosJson: '',
      requiereConfirmacion: false,
      confirmacionTitulo: '',
      confirmacionTexto: '',
      activo: true,
    });
  }

  editarAccion(accion: UiAccion): void {
    this.modo.set('accion');
    this.accionEdit.set(accion);
    this.formAccion.reset({
      codigo: accion.codigo,
      descripcion: accion.descripcion ?? '',
      tipo: accion.tipo,
      ejecucion: accion.ejecucion,
      endpoint: accion.endpoint ?? '',
      metodoHttp: accion.metodoHttp ?? '',
      parametrosJson: accion.parametrosJson ?? '',
      requiereConfirmacion: accion.requiereConfirmacion,
      confirmacionTitulo: accion.confirmacionTitulo ?? '',
      confirmacionTexto: accion.confirmacionTexto ?? '',
      activo: accion.activo,
    });
  }

  guardarAccion(): void {
    if (this.formAccion.invalid || this.jsonInvalido) {
      this.formAccion.markAllAsTouched();
      return;
    }

    const valor = this.formAccion.getRawValue();
    const dto: Record<string, unknown> = {
      codigo: valor.codigo.trim().toUpperCase(),
      descripcion: valor.descripcion.trim() || null,
      tipo: valor.tipo,
      ejecucion: valor.ejecucion,
      endpoint: valor.endpoint.trim() || null,
      metodoHttp: valor.metodoHttp || null,
      parametrosJson: valor.parametrosJson.trim() || null,
      requiereConfirmacion: valor.requiereConfirmacion,
      confirmacionTitulo: valor.confirmacionTitulo.trim() || null,
      confirmacionTexto: valor.confirmacionTexto.trim() || null,
      activo: valor.activo,
    };

    this.guardar.emit({
      recurso: 'acciones',
      id: this.accionEdit()?.id,
      dto,
    });
  }

  pedirEliminarAccion(accion: UiAccion): void {
    const usos = this.botones().filter((boton) => boton.accionId === accion.id).length;

    if (
      window.confirm(
        `Se eliminará (lógicamente) la acción "${accion.codigo}".\n\n` +
          `Referencias detectadas en esta pantalla: ${usos} botón(es).`
      )
    ) {
      this.eliminar.emit({ recurso: 'acciones', id: accion.id });
    }
  }

  cerrarEditor(): void {
    this.modo.set('ninguno');
    this.botonEdit.set(null);
    this.accionEdit.set(null);
  }
}
