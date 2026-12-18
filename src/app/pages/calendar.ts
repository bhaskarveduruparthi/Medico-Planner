import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { PlanDay } from '../core/models';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { REV_NAMES, dayKind, fmtDate, monthName, parseIso, shortLabel, todayIso } from '../core/util';
import { DayLog } from '../shared/day-log';
import { DayPlan } from '../shared/day-plan';

interface Cell {
    date: string;
    n: number;
    day: PlanDay | null;
}

@Component({
    selector: 'app-calendar',
    imports: [DayPlan, DayLog, RouterLink],
    template: `
        <div class="page">
            <header class="page-head">
                <div>
                    <h1>Plan</h1>
                    <p>16 January to 20 May, four revisions and 26 grand tests</p>
                </div>
            </header>

            <div class="month-tabs" role="tablist" aria-label="Month">
                @for (m of months; track m.m) {
                    <button role="tab" [class.on]="month() === m.m" [attr.aria-selected]="month() === m.m" (click)="month.set(m.m)">{{ m.label }}</button>
                }
            </div>

            <div class="two-col mt">
                <div>
                    <div class="group pad">
                        <div class="cal">
                            @for (w of weekdays; track w) {
                                <div class="wd">{{ w }}</div>
                            }
                            @for (c of cells(); track c.date) {
                                @if (c.day; as d) {
                                    <button
                                        type="button"
                                        class="cal-cell"
                                        [class]="'cal-cell kind-' + kind(d)"
                                        [class.is-today]="c.date === store.today()"
                                        [class.sel]="c.date === selected()"
                                        (click)="pick(d)"
                                        [attr.aria-label]="aria(d)"
                                    >
                                        <span class="n">{{ c.n }}</span>
                                        <span class="lbl">{{ label(d) }}</span>
                                        @if (statusIcon(d); as icon) {
                                            <span class="st">{{ icon }}</span>
                                        }
                                        <span class="bar"><i [style.width.%]="(stats.dayCompletion().get(d.date) ?? 0) * 100"></i></span>
                                    </button>
                                } @else {
                                    <div class="cal-cell out"><span class="n">{{ c.n || '' }}</span></div>
                                }
                            }
                        </div>
                    </div>

                    <h3 class="group-title only-phone" style="margin-top:22px">{{ monthLabel() }} at a glance</h3>
                    <div class="group only-phone">
                        @for (d of monthDays(); track d.date) {
                            <a class="row" [routerLink]="link(d)" [class]="'row kind-' + kind(d)" [class.selected]="d.date === selected()">
                                <span class="dot"></span>
                                <span class="grow">
                                    <span class="title ellipsis" style="display:block">{{ d.subjects }}</span>
                                    <span class="sub">{{ d.weekday }} {{ fmt(d.date) }}, {{ revName(d) }}</span>
                                </span>
                                @if (statusIcon(d); as icon) {
                                    <span class="value">{{ icon }}</span>
                                }
                                <i class="pi pi-chevron-right chev only-phone"></i>
                            </a>
                        }
                    </div>
                </div>

                <div class="sticky only-ipad" style="min-width:0">
                    @if (selectedDay(); as d) {
                        <app-day-plan [day]="d" />
                        <div class="mt"><app-day-log [day]="d" title="Log for this day" /></div>
                    }
                </div>
            </div>
        </div>
    `
})
export class CalendarPage {
    store = inject(Store);
    stats = inject(Stats);
    private route = inject(ActivatedRoute);
    private router = inject(Router);

    weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    months = [0, 1, 2, 3, 4].map((m) => ({ m, label: monthName(m) }));

    private param = toSignal(this.route.paramMap.pipe(map((p) => p.get('date'))), { initialValue: null });

    selected = computed(() => this.param() ?? this.stats.focusDay()?.date ?? null);
    selectedDay = computed(() => (this.selected() ? this.stats.byDate().get(this.selected()!) ?? null : null));

    month = signal(parseIso(this.selected() ?? '2027-01-16').getMonth());
    monthLabel = computed(() => monthName(this.month()));

    cells = computed<Cell[]>(() => {
        const m = this.month();
        const first = new Date(2027, m, 1);
        const lead = (first.getDay() + 6) % 7;
        const daysIn = new Date(2027, m + 1, 0).getDate();
        const out: Cell[] = [];
        for (let i = 0; i < lead; i++) out.push({ date: `lead-${i}`, n: 0, day: null });
        for (let n = 1; n <= daysIn; n++) {
            const iso = todayIso(new Date(2027, m, n));
            out.push({ date: iso, n, day: this.stats.byDate().get(iso) ?? null });
        }
        return out;
    });

    monthDays = computed(() => this.stats.days().filter((d) => parseIso(d.date).getMonth() === this.month()));

    kind = dayKind;
    label = shortLabel;
    fmt = (iso: string) => fmtDate(iso);
    revName = (d: PlanDay) => REV_NAMES[d.rev];

    statusIcon(d: PlanDay): string | null {
        const s = this.store.data().progress[d.date]?.status;
        if (s === 'Yes') return '✓';
        if (s === 'Partial') return '◐';
        if (s === 'No' || (d.date < this.store.today() && !s)) return '•';
        return null;
    }

    aria(d: PlanDay) {
        return `${d.weekday} ${fmtDate(d.date)}: ${d.subjects}`;
    }

    /** iPad shows the day next to the grid; iPhone opens it full screen. */
    pick(d: PlanDay) {
        if (window.matchMedia('(min-width: 768px)').matches) this.router.navigate(['/plan', d.date], { replaceUrl: true });
        else this.router.navigate(['/day', d.date]);
    }

    link(d: PlanDay) {
        return window.matchMedia('(min-width: 768px)').matches ? ['/plan', d.date] : ['/day', d.date];
    }
}
