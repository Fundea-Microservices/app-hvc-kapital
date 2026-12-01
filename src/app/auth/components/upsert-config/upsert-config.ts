import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, OnDestroy, Output, effect, inject, input, signal } from '@angular/core';

import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IConfig, TipoConfiguracion } from '../../../../interfaces/auth';
import { IConfigModulo, IConfigFuncionalidad } from '../../../../interfaces/config';
import { InfoTooltipComponent } from '../../../shared/components/info-tooltip/info-tooltip';

export interface basicObject {
    key: string;
    value: string;
}


@Component({
    selector: 'app-upsert-config',
    standalone: true,
    imports: [ReactiveFormsModule, InfoTooltipComponent],
    templateUrl: './upsert-config.html',
    styleUrls: ['./upsert-config.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpsertConfigComponent implements OnDestroy {
    fb = inject(FormBuilder);
    cdr = inject(ChangeDetectorRef);

    // Inputs
    config = input.required<IConfig>();
    nuevo = input<boolean>(true);
    isLoading = input<boolean>(false);
    key = input<number>(0);
    /** Módulos disponibles para elegir la funcionalidad del parámetro. */
    modulos = input<IConfigModulo[]>([]);
    /** Funcionalidades disponibles; se filtran por el módulo del formulario. */
    funcionalidades = input<IConfigFuncionalidad[]>([]);
    arrayValues = signal<string[]>([]);
    objectValues = signal<basicObject[]>([]);

    // Outputs
    @Output() save = new EventEmitter<IConfig>();
    @Output() cancel = new EventEmitter<void>();

    // State
    form = signal<FormGroup>(this.fb.group({}));
    tipoOptions = Object.values(TipoConfiguracion);

    private lastConfigId?: string;
    private lastKey?: number;
    private lastNuevo?: boolean;

    jsonError = signal<string>('');

    constructor() {
        effect(() => {
            const isNuevo = this.nuevo();
            const cfg = this.config();
            const k = this.key();

            if (this.lastConfigId === cfg?.id && this.lastKey === k && this.lastNuevo === isNuevo && this.form()) {
                return;
            }

            const parsed = this.parseValorByTipo(cfg?.tipo || TipoConfiguracion.STRING, cfg?.valor ?? '');

            const funcionalidadId = cfg.funcionalidadId || cfg.funcionalidad?.id || '';
            const moduloId = cfg.funcionalidad?.moduloId
                || this.funcionalidades().find(p => p.id === funcionalidadId)?.moduloId
                || '';

            const form = this.fb.group({
                // Solo filtra el select de funcionalidades; no se envía al API.
                moduloId: [moduloId, [Validators.required]],
                funcionalidadId: [funcionalidadId, [Validators.required]],
                llave: [cfg.llave || '', [Validators.required, Validators.minLength(2)]],
                tipo: [cfg.tipo || TipoConfiguracion.STRING, [Validators.required]],
                valorString: [parsed.valorString || ''],
                valorNumber: [parsed.valorNumber ?? null],
                valorBoolean: [parsed.valorBoolean ?? false],
                valorArray: [parsed.valorArray || ''],
                valorObject: [parsed.valorObject || ''],
                descripcion: [cfg.descripcion || ''],
                activo: [cfg.activo ?? true],
            });

            this.form.set(form);
            this.jsonError.set('');

            // track inputs
            this.lastConfigId = cfg?.id;
            this.lastKey = k;
            this.lastNuevo = isNuevo;

            // Initialize helper arrays for ARRAY/OBJECT editors
            const currentTipo = form.get('tipo')?.value as TipoConfiguracion;
            if (currentTipo === TipoConfiguracion.ARRAY) {
                try {
                    const arr = JSON.parse(String(form.get('valorArray')?.value || '[]'));
                    this.arrayValues.set(Array.isArray(arr) ? arr.map((x: any) => String(x)) : []);
                } catch { this.arrayValues.set([]); }
            } else if (currentTipo === TipoConfiguracion.OBJECT) {
                try {
                    const obj = JSON.parse(String(form.get('valorObject')?.value || '{}'));
                    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                        const entries: basicObject[] = Object.keys(obj).map(k => ({ key: k, value: String(obj[k]) }));
                        this.objectValues.set(entries);
                    } else {
                        this.objectValues.set([]);
                    }
                } catch { this.objectValues.set([]); }
            } else {
                this.arrayValues.set([]);
                this.objectValues.set([]);
            }
        });
    }

    /** Funcionalidades del módulo elegido, ordenadas como en el catálogo. */
    funcionalidadesDelModulo(moduloId: string): IConfigFuncionalidad[] {
        return this.funcionalidades()
            .filter(p => p.moduloId === moduloId)
            .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
    }

    /** Al cambiar de módulo se limpia la funcionalidad si no pertenece al destino. */
    onModuloChange(moduloId: string): void {
        const funcionalidadId = String(this.form().get('funcionalidadId')?.value ?? '');
        if (!funcionalidadId) return;
        const pertenece = this.funcionalidades().some(p => p.id === funcionalidadId && p.moduloId === moduloId);
        if (!pertenece) this.form().get('funcionalidadId')?.setValue('');
    }

    /** Módulo elegido en el formulario, si existe en el catálogo. */
    moduloSeleccionado(): IConfigModulo | undefined {
        const id = String(this.form().get('moduloId')?.value ?? '');
        return this.modulos().find((m) => m.id === id);
    }

    /** El módulo elegido está desactivado y no admite parámetros nuevos. */
    moduloInactivo(): boolean {
        return this.moduloSeleccionado()?.activo === false;
    }

    /** Descripción del módulo elegido, para explicar su alcance bajo el selector. */
    descripcionModulo(): string {
        return (this.moduloSeleccionado()?.descripcion || '').trim();
    }

    /** Funcionalidad elegida en el formulario, si existe en el catálogo. */
    funcionalidadSeleccionada(): IConfigFuncionalidad | undefined {
        const id = String(this.form().get('funcionalidadId')?.value ?? '');
        return this.funcionalidades().find((p) => p.id === id);
    }

    /** Descripción de la funcionalidad elegida, para explicar su alcance. */
    descripcionFuncionalidad(): string {
        return (this.funcionalidadSeleccionada()?.descripcion || '').trim();
    }

    get btnText(): string {
        return this.nuevo() ? 'Crear Configuración' : 'Actualizar Configuración';
    }

    onSubmit() {
        const form = this.form();
        if (!form || form.invalid) return;

        // Un módulo desactivado no admite parámetros nuevos: misma regla que
        // aplica la API al validar la funcionalidad asociada.
        if (this.moduloInactivo()) return;

        // Serialize valor according to tipo
        const tipo: TipoConfiguracion = form.get('tipo')?.value;
        const serialize = this.serializeValor(tipo);
        if (!serialize.ok) {
            this.jsonError.set(serialize.error || 'Valor inválido');
            this.cdr.markForCheck();
            return;
        }

        this.jsonError.set('');
        const cfg: IConfig = {
            ...this.config(),
            funcionalidadId: String(form.get('funcionalidadId')?.value ?? ''),
            funcionalidad: undefined,
            llave: form.get('llave')?.value,
            tipo,
            valor: serialize.valor!,
            descripcion: form.get('descripcion')?.value,
            activo: form.get('activo')?.value,
        } as IConfig;

        this.save.emit(cfg);
    }

    onCancel() {
        this.cancel.emit();
    }

    private parseValorByTipo(tipo: TipoConfiguracion, raw: string): { valorString?: string; valorNumber?: number | null; valorBoolean?: boolean; valorArray?: string; valorObject?: string } {
        try {
            switch (tipo) {
                case TipoConfiguracion.NUMBER:
                    return { valorNumber: raw !== undefined && raw !== null && raw !== '' ? Number(raw) : null };
                case TipoConfiguracion.BOOLEAN:
                    return { valorBoolean: String(raw).toLowerCase() === 'true' };
                case TipoConfiguracion.ARRAY: {
                    const parsed = JSON.parse(raw || '[]');
                    return { valorArray: JSON.stringify(Array.isArray(parsed) ? parsed : [], null, 2) };
                }
                case TipoConfiguracion.OBJECT: {
                    const parsed = JSON.parse(raw || '{}');
                    return { valorObject: JSON.stringify(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}, null, 2) };
                }
                case TipoConfiguracion.STRING:
                default:
                    return { valorString: raw || '' };
            }
        } catch {
            // If parsing fails, return the raw text to let user fix
            if (tipo === TipoConfiguracion.ARRAY) return { valorArray: raw || '[]' };
            if (tipo === TipoConfiguracion.OBJECT) return { valorObject: raw || '{}' };
            return { valorString: raw || '' };
        }
    }

    private serializeValor(tipo: TipoConfiguracion): { ok: boolean; valor?: string; error?: string } {
        const form = this.form();
        try {
            switch (tipo) {
                case TipoConfiguracion.NUMBER: {
                    const n = form.get('valorNumber')?.value;
                    if (n === null || n === undefined || n === '') return { ok: false, error: 'Ingrese un número válido' };
                    const num = Number(n);
                    if (Number.isNaN(num)) return { ok: false, error: 'El valor no es un número' };
                    return { ok: true, valor: String(num) };
                }
                case TipoConfiguracion.BOOLEAN: {
                    const b = !!form.get('valorBoolean')?.value;
                    return { ok: true, valor: String(b) };
                }
                case TipoConfiguracion.ARRAY: {
                    const txt = String(form.get('valorArray')?.value || '');
                    const parsed = JSON.parse(txt || '[]');
                    if (!Array.isArray(parsed)) return { ok: false, error: 'Debe ingresar un arreglo JSON válido' };
                    return { ok: true, valor: JSON.stringify(parsed) };
                }
                case TipoConfiguracion.OBJECT: {
                    const txt = String(form.get('valorObject')?.value || '');
                    const parsed = JSON.parse(txt || '{}');
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'Debe ingresar un objeto JSON válido' };
                    return { ok: true, valor: JSON.stringify(parsed) };
                }
                case TipoConfiguracion.STRING:
                default: {
                    const s = String(form.get('valorString')?.value || '');
                    return { ok: true, valor: s };
                }
            }
        } catch (e: any) {
            return { ok: false, error: 'JSON inválido: ' + (e?.message || e) };
        }
    }

    ngOnDestroy(): void {
        // nothing to clean up for now
    }

    addElement(input: HTMLInputElement) {
        const value = input.value.trim();
        if (value === '') return;

        this.arrayValues.update((prev) => [...prev, value]);
        input.value = ''; // ✅ limpia el input

        // Actualizamos el valor del form como JSON bonito
        const json = JSON.stringify(this.arrayValues(), null, 2);
        this.form().get('valorArray')?.setValue(json);
    }

    removeElement(index: number) {
        this.arrayValues.update((prev) => prev.filter((_, i) => i !== index));

        // Actualizamos el valor del form como JSON bonito
        const json = JSON.stringify(this.arrayValues(), null, 2);
        this.form().get('valorArray')?.setValue(json);
    }

    addElementObj(nameInput: HTMLInputElement, valueInput: HTMLInputElement) {
        const name = nameInput.value.trim();
        const value = valueInput.value.trim();
        if (name === '' || value === '') return;

        this.objectValues.update((prev) => [...prev, { key: name, value }]);
        nameInput.value = ''; // ✅ limpia el input
        valueInput.value = ''; // ✅ limpia el input

        // Actualizamos el valor del form como JSON (objeto clave:valor)
        const obj = this.objectValues().reduce((acc: any, cur) => { acc[cur.key] = cur.value; return acc; }, {} as any);
        const json = JSON.stringify(obj, null, 2);
        this.form().get('valorObject')?.setValue(json);
    }

    removeElementObj(index: number) {
        this.objectValues.update((prev) => prev.filter((_, i) => i !== index));

        // Actualizamos el valor del form como JSON (objeto clave:valor)
        const obj = this.objectValues().reduce((acc: any, cur) => { acc[cur.key] = cur.value; return acc; }, {} as any);
        const json = JSON.stringify(obj, null, 2);
        this.form().get('valorObject')?.setValue(json);
    }
}
