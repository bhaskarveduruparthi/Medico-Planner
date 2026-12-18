import { Component, input, model, output } from '@angular/core';

/** Number field with big − / + buttons: easier than a tiny keyboard field on iPhone. */
@Component({
    selector: 'app-stepper',
    template: `
        <div class="stepper">
            <button type="button" (click)="bump(-step())" [attr.aria-label]="'Decrease ' + label()">−</button>
            <input
                [id]="inputId()"
                type="text"
                [attr.inputmode]="decimal() ? 'decimal' : 'numeric'"
                [value]="value() ?? ''"
                (change)="typed($any($event.target).value)"
                [attr.aria-label]="label()"
                placeholder="–"
            />
            <button type="button" (click)="bump(step())" [attr.aria-label]="'Increase ' + label()">+</button>
        </div>
    `
})
export class Stepper {
    value = model<number | null>(null);
    step = input(1);
    max = input(100000);
    decimal = input(false);
    label = input('');
    inputId = input<string | null>(null);
    changed = output<number | null>();

    bump(d: number) {
        const v = Math.min(this.max(), Math.max(0, (this.value() ?? 0) + d));
        this.set(Math.round(v * 100) / 100);
    }

    typed(raw: string) {
        const s = raw.replace(',', '.').trim();
        if (s === '') return this.set(null);
        const n = Number(s);
        if (isNaN(n)) return this.set(this.value());
        this.set(Math.min(this.max(), Math.max(0, this.decimal() ? Math.round(n * 100) / 100 : Math.round(n))));
    }

    private set(v: number | null) {
        this.value.set(v);
        this.changed.emit(v);
    }
}
