import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { dayKind, fmtDate } from '../core/util';
import { DayLog } from '../shared/day-log';
import { DayPlan } from '../shared/day-plan';
import { PlanStrip } from '../shared/plan-strip';

@Component({
    selector: 'app-today',
    imports: [DayPlan, DayLog, PlanStrip, RouterLink],
    template: `
        @if (day(); as d) {
            <div class="page" [class]="'page kind-' + kind()">
                <header class="page-head">
                    <div>
                        <h1>{{ heading() }}</h1>
                        <p>{{ subheading() }}</p>
                    </div>
                    <div class="actions">
                        <button class="icon-btn" (click)="go(-1)" [disabled]="!prevDate()" aria-label="Previous day"><i class="pi pi-chevron-left"></i></button>
                        <button class="icon-btn" (click)="go(1)" [disabled]="!nextDate()" aria-label="Next day"><i class="pi pi-chevron-right"></i></button>
                    </div>
                </header>

                @if (isOther()) {
                    <a routerLink="/" class="back-link" style="margin:-8px 0 8px"><i class="pi pi-arrow-left" style="font-size:13px"></i> Back to today</a>
                }

                @if (stats.phase() === 'before' && !isOther()) {
                    <div class="banner" style="background:color-mix(in srgb, var(--accent) 12%, var(--card))">
                        <i class="pi pi-flag"></i>
                        <span>The plan starts on Saturday 16 January, in {{ stats.daysToStart() }} day{{ stats.daysToStart() === 1 ? '' : 's' }}. Here is what day 1 looks like.</span>
                    </div>
                }

                <section class="group pad" style="margin-bottom:20px">
                    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:12px;flex-wrap:wrap">
                        <strong style="font-size:17px">{{ stripTitle() }}</strong>
                        <span class="muted tnum" style="font-size:14px">{{ doneCount() }} of 125 days done@if (stats.backlog().length) {, {{ stats.backlog().length }} behind}</span>
                    </div>
                    <app-plan-strip [selected]="d.date" />
                </section>

                <div class="two-col">
                    <div>
                        <app-day-plan [day]="d" />
                    </div>
                    <div class="sticky">
                        <app-day-log [day]="d" [title]="logTitle()" />
                    </div>
                </div>
            </div>
        }
    `
})
export class TodayPage {
    store = inject(Store);
    stats = inject(Stats);
    private route = inject(ActivatedRoute);
    private router = inject(Router);

    private param = toSignal(this.route.paramMap.pipe(map((p) => p.get('date'))), { initialValue: null });

    day = computed(() => {
        const p = this.param();
        return (p && this.stats.byDate().get(p)) || this.stats.focusDay();
    });

    isOther = computed(() => {
        const d = this.day();
        return !!this.param() && !!d && d.date !== this.stats.focusDay()?.date;
    });

    kind = computed(() => {
        const d = this.day();
        return d ? dayKind(d) : 'r1';
    });

    heading = computed(() => {
        const d = this.day();
        if (!d) return '';
        if (d.date === this.store.today()) return 'Today';
        return fmtDate(d.date, true);
    });

    subheading = computed(() => {
        const left = this.stats.daysLeft();
        return `${left} day${left === 1 ? '' : 's'} to 20 May`;
    });

    stripTitle = computed(() => {
        const d = this.day();
        return d ? `Day ${d.dayNo} of the 125-day plan` : '';
    });

    logTitle = computed(() => (this.day()?.date === this.store.today() ? 'Tonight’s log' : 'Log for this day'));

    doneCount = computed(() => Object.values(this.store.data().progress).filter((p) => p.status === 'Yes').length);

    private index = computed(() => this.stats.days().findIndex((x) => x.date === this.day()?.date));
    prevDate = computed(() => this.stats.days()[this.index() - 1]?.date ?? null);
    nextDate = computed(() => this.stats.days()[this.index() + 1]?.date ?? null);

    go(dir: number) {
        const target = dir < 0 ? this.prevDate() : this.nextDate();
        if (!target) return;
        if (target === this.stats.focusDay()?.date) this.router.navigate(['/']);
        else this.router.navigate(['/day', target], { replaceUrl: true });
    }
}
