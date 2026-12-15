import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { CustomIconComponent } from '../../../../shared/components/custom-icon/custom-icon.component';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination';
import { IPagination } from '../../../../../interfaces/shared';
import {
  UiBoton,
  UiColumna,
  UiCuerpo,
  UiFila,
} from '../../models/dynamic-ui.models';

/**
 * Cuerpo TABLA: pinta las columnas configuradas (`origen`, `tipoDato`,
 * `alineacion`, `anchoPx`) y las acciones de fila (`ambito = FILA`).
 *
 * No consulta datos ni ejecuta acciones: recibe filas desde el shell y emite
 * `accionFila`, `alternar` y `paginaChange`.
 */
@Component({
  selector: 'app-dynamic-table',
  standalone: true,
  imports: [CustomIconComponent, PaginationComponent],
  templateUrl: './dynamic-table.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicTableComponent {
  cuerpo = input.required<UiCuerpo>();
  filas = input<UiFila[]>([]);
  total = input<number>(0);
  pagina = input<number>(1);
  limite = input<number>(10);
  cargando = input<boolean>(false);
  botonesFila = input<UiBoton[]>([]);

  accionFila = output<{ boton: UiBoton; fila: UiFila; cuerpo: UiCuerpo }>();
  alternar = output<{
    columna: UiColumna;
    fila: UiFila;
    activo: boolean;
    cuerpo: UiCuerpo;
  }>();
  paginaChange = output<number>();

  readonly columnas = computed<UiColumna[]>(() =>
    [...(this.cuerpo().columnas ?? [])].sort((a, b) => a.orden - b.orden)
  );

  readonly paginacion = computed<IPagination>(() => ({
    page: this.pagina(),
    pageSize: this.limite(),
    totalItems: this.total(),
  }));

  readonly hayAcciones = computed(() => this.botonesFila().length > 0);

  readonly totalColumnas = computed(
    () => this.columnas().length + (this.hayAcciones() ? 1 : 0) + 1
  );

  /** Número de fila absoluto (índice + offset de página). */
  indiceFila(indice: number): number {
    return (this.pagina() - 1) * this.limite() + indice + 1;
  }

  valor(fila: UiFila, columna: UiColumna): unknown {
    if (!columna.campoCodigo) return null;

    let actual: unknown = fila;
    for (const parte of columna.campoCodigo.split('.')) {
      if (actual === null || actual === undefined) return null;
      actual = (actual as Record<string, unknown>)[parte];
    }
    return actual ?? null;
  }

  /** Texto mostrado según `tipoDato` (BOOLEAN_SWITCH se dibuja aparte). */
  textoCelda(fila: UiFila, columna: UiColumna): string {
    const valor = this.valor(fila, columna);
    if (valor === null || valor === undefined) return '—';

    switch (columna.tipoDato) {
      case 'MONEDA': {
        const numero = Number(valor);
        return Number.isFinite(numero)
          ? new Intl.NumberFormat('es-HN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(numero)
          : String(valor);
      }
      case 'NUMERO': {
        const numero = Number(valor);
        return Number.isFinite(numero)
          ? new Intl.NumberFormat('es-HN').format(numero)
          : String(valor);
      }
      case 'FECHA': {
        const fecha = new Date(String(valor));
        return Number.isNaN(fecha.getTime())
          ? String(valor)
          : new Intl.DateTimeFormat('es-HN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }).format(fecha);
      }
      case 'BOOLEAN_SWITCH':
        return valor ? 'Activo' : 'Inactivo';
      default:
        if (typeof valor === 'object') {
          return JSON.stringify(valor);
        }
        return String(valor);
    }
  }

  alineacion(columna: UiColumna): string {
    switch (columna.alineacion) {
      case 'CENTRO':
        return 'text-center';
      case 'DER':
        return 'text-right';
      default:
        return 'text-left';
    }
  }

  claseBoton(boton: UiBoton): string {
    switch (boton.variante) {
      case 'DANGER':
        return 'bg-danger text-white hover:opacity-90';
      case 'SECONDARY':
        return 'border border-primary-light bg-white text-primary-dark hover:bg-hover';
      case 'ACCENT':
        return 'bg-accent-orange text-primary-dark hover:opacity-90';
      case 'GOLD':
        return 'bg-accent-gold text-primary-dark hover:opacity-90';
      case 'GHOST':
        return 'text-primary hover:bg-hover';
      default:
        return 'bg-primary text-white hover:opacity-90';
    }
  }

  alternarFila(columna: UiColumna, fila: UiFila, activo: boolean): void {
    this.alternar.emit({ columna, fila, activo, cuerpo: this.cuerpo() });
  }

  ejecutar(boton: UiBoton, fila: UiFila): void {
    this.accionFila.emit({ boton, fila, cuerpo: this.cuerpo() });
  }

  cambiarPagina(paginacion: IPagination): void {
    this.paginaChange.emit(paginacion.page);
  }
}
