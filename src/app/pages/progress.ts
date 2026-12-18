import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartModule } from 'primeng/chart';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { ThemeService } from '../core/theme.service';
import { REV_NAMES, fmtDate, pct } from '../core/util';
import { baseChartOptions, cssVar } from '../shared/chart-theme';

/** The workbook's Dashboard sheet. */
@Component({
    selector: 'app-progress',
    imports: [ChartModule, RouterLink],
    template: `
        <div class="page">
            <header class="page-head">
                <div>
                    <h1>Progress</h1>
                    <p>{{ stats.daysLeft() }} days to 20 May</p>
                </div>
            </header>

            <div class="tiles">
                <a class="tile" routerLink="/subjects"><span class="k">Syllabus revised</span><span class="v">{{ pctFn(stats.subjectRevisionsDone() / 76) }}</span><span class="h">{{ stats.subjectRevisionsDone() }} of 76 subject-revisions</span></a>
                <a class="tile" routerLink="/plan"><span class="k">Backlog</span><span class="v" [style.color]="stats.backlog().length ? 'var(--bad)' : null">{{ stats.backlog().length }}</span><span class="h">past days not marked done</span></a>
                <div class="tile"><span class="k">Study hours</span><span class="v">{{ round(stats.hoursDone()) }}</span><span class="h">of {{ round(stats.hoursPlanned()) }} planned</span></div>
                <div class="tile"><span class="k">MCQs attempted</span><span class="v">{{ stats.mcq().attempted.toLocaleString('en-IN') }}</span><span class="h">accuracy {{ pctFn(stats.mcq().accuracy) }}</span></div>
                <a class="tile" routerLink="/tests"><span class="k">Grand tests</span><span class="v">{{ stats.gtSummary().attempted }}</span><span class="h">of 26, average {{ roundN(stats.gtSummary().average) }}</span></a>
                <a class="tile" routerLink="/plan"><span class="k">Days done</span><span class="v">{{ stats.daysDone() }}</span><span class="h">of 125 marked done</span></a>
            </div>

            <div class="two-col" style="margin-top:4px">
                <div>
                    <h3 class="group-title" style="margin-top:22px">Four revisions</h3>
                    <div class="group">
                        @for (r of stats.revisionProgress(); track r.rev) {
                            <a class="row" routerLink="/subjects" [class]="'row kind-r' + r.rev">
                                <span class="grow">
                                    <span class="title">{{ revNames[r.rev] }}</span>
                                    <span class="bar-track" style="display:block;margin-top:8px"><i [style.width.%]="r.pct * 100"></i></span>
                                </span>
                                <span class="value" style="min-width:64px;text-align:right">{{ r.done }} / 19</span>
                            </a>
                        }
                    </div>

                    <h3 class="group-title" style="margin-top:22px">Hours per week</h3>
                    <div class="group pad">
                        <div class="chart-box"><p-chart type="bar" [data]="hoursData()" [options]="barOptions()" height="100%" /></div>
                    </div>
                </div>
                <div>
                    <h3 class="group-title" style="margin-top:22px">Grand test scores</h3>
                    <div class="group pad">
                        @if (stats.gtSummary().attempted) {
                            <div class="chart-box"><p-chart type="line" [data]="gtData()" [options]="lineOptions()" height="100%" /></div>
                        } @else {
                            <div class="empty"><i class="pi pi-chart-line"></i>The first grand test is on Thursday 21 January.</div>
                        }
                    </div>

                    <h3 class="group-title" style="margin-top:22px">MCQ accuracy by week</h3>
                    <div class="group pad">
                        @if (stats.mcq().attempted > 0) {
                            <div class="chart-box" style="height:220px"><p-chart type="line" [data]="accuracyData()" [options]="pctOptions()" height="100%" /></div>
                        } @else {
                            <div class="empty"><i class="pi pi-percentage"></i>Accuracy appears after the first night's MCQ log.</div>
                        }
                    </div>

                    @if (stats.backlog().length) {
                        <h3 class="group-title" style="margin-top:22px">Catch up on</h3>
                        <div class="group">
                            @for (d of stats.backlog().slice(-6).reverse(); track d.date) {
                                <a class="row" [routerLink]="['/day', d.date]">
                                    <span class="grow"><span class="title ellipsis" style="display:block">{{ d.subjects }}</span><span class="sub">{{ d.weekday }} {{ fmt(d.date) }}</span></span>
                                    <i class="pi pi-chevron-right chev"></i>
                                </a>
                            }
                        </div>
                    }
                </div>
            </div>
        </div>
    `
})
export class ProgressPage {
    store = inject(Store);
    stats = inject(Stats);
    private theme = inject(ThemeService);
    revNames = REV_NAMES;

    pctFn = (v: number | null) => pct(v);
    round = (v: number) => Math.round(v).toLocaleString('en-IN');
    fmt = (iso: string) => fmtDate(iso);
    roundN = (v: number | null) => (v == null ? '–' : Math.round(v));

    hoursData = computed(() => {
        this.theme.mode();
        const w = this.stats.weeks();
        return {
            labels: w.map((x) => fmtDate(x.start)),
            datasets: [
                { label: 'Planned', data: w.map((x) => x.planned), backgroundColor: cssVar('--line'), borderRadius: 4 },
                { label: 'Done', data: w.map((x) => x.actual), backgroundColor: cssVar('--r1'), borderRadius: 4 }
            ]
        };
    });

    gtData = computed(() => {
        this.theme.mode();
        const rows = this.stats.gtRows().filter((r) => r.score != null);
        return {
            labels: rows.map((r) => r.plan.no.replace('GT-', 'GT ')),
            datasets: [{ label: 'Score', data: rows.map((r) => r.score), borderColor: cssVar('--gt'), backgroundColor: cssVar('--gt'), tension: 0.3, pointRadius: 4 }]
        };
    });

    accuracyData = computed(() => {
        this.theme.mode();
        const w = this.stats.weeks().filter((x) => x.mcqs > 0);
        return {
            labels: w.map((x) => fmtDate(x.start)),
            datasets: [{ label: 'Accuracy %', data: w.map((x) => Math.round((x.correct / x.mcqs) * 100)), borderColor: cssVar('--r1'), backgroundColor: cssVar('--r1'), tension: 0.3, pointRadius: 3 }]
        };
    });

    barOptions = computed(() => {
        this.theme.mode();
        return baseChartOptions();
    });
    lineOptions = computed(() => {
        this.theme.mode();
        const o = baseChartOptions() as { plugins: { legend: { display?: boolean } } };
        o.plugins.legend.display = false;
        return o;
    });
    pctOptions = computed(() => {
        this.theme.mode();
        const o = baseChartOptions() as { plugins: { legend: { display?: boolean } }; scales: { y: Record<string, unknown> } };
        o.plugins.legend.display = false;
        o.scales.y = { ...o.scales.y, beginAtZero: false, suggestedMin: 40, max: 100 };
        return o;
    });
}
