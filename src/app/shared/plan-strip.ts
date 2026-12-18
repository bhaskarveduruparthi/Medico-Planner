import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { dayKind, fmtDate } from '../core/util';

/** The 125-day ruler: one tick per plan day, coloured by cycle, filled as days get done. */
@Component({
    selector: 'app-plan-strip',
    imports: [RouterLink],
    template: `
        <div class="strip" role="list" aria-label="125-day plan">
            @for (t of ticks(); track t.date) {
                <a
                    role="listitem"
                    [routerLink]="['/day', t.date]"
                    [class]="'kind-' + t.kind"
                    [class.fill]="t.state === 'fill'"
                    [class.half]="t.state === 'half'"
                    [class.miss]="t.state === 'miss'"
                    [class.today]="t.date === selected()"
                    [attr.aria-label]="t.label"
                    [title]="t.label"
                ></a>
            }
        </div>
        <div class="strip-scale">
            @for (m of months(); track m.label) {
                <span [style.left.%]="m.left" [class.end]="m.end">{{ m.label }}</span>
            }
        </div>
        <div class="legend">
            <span class="kind-r1"><i class="dot"></i>R1</span>
            <span class="kind-r2"><i class="dot"></i>R2</span>
            <span class="kind-r3"><i class="dot"></i>R3</span>
            <span class="kind-r4"><i class="dot"></i>R4</span>
            <span class="kind-gt"><i class="dot"></i>Grand test</span>
            <span class="kind-buffer"><i class="dot"></i>Buffer</span>
        </div>
    `
})
export class PlanStrip {
    private stats = inject(Stats);
    private store = inject(Store);
    selected = input<string | null>(null);

    ticks = computed(() => {
        const prog = this.store.data().progress;
        const t = this.store.today();
        return this.stats.days().map((d) => {
            const st = prog[d.date]?.status;
            const state = st === 'Yes' ? 'fill' : st === 'Partial' ? 'half' : d.date < t ? 'miss' : 'open';
            return {
                date: d.date,
                kind: dayKind(d),
                state,
                label: `Day ${d.dayNo}, ${fmtDate(d.date, true)}: ${d.subjects}${st ? ' (' + (st === 'Yes' ? 'done' : st.toLowerCase()) + ')' : ''}`
            };
        });
    });

    /** Month labels placed where that month starts on the ruler. */
    months = computed(() => {
        const days = this.stats.days();
        const n = days.length || 1;
        const out: { label: string; left: number; end?: boolean }[] = [];
        days.forEach((d, i) => {
            if (i === 0) out.push({ label: fmtDate(d.date), left: 0 });
            else if (d.date.endsWith('-01') && i / n < 0.86) out.push({ label: fmtDate(d.date).split(' ')[1], left: (i / n) * 100 });
        });
        if (days.length) out.push({ label: fmtDate(days[days.length - 1].date), left: 100, end: true });
        return out;
    });
}
