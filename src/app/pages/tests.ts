import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChartModule } from 'primeng/chart';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { map } from 'rxjs';
import { GT_MISTAKES, GtResult } from '../core/models';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { ThemeService } from '../core/theme.service';
import { fmtDate, gtAccuracy, gtScore, pct } from '../core/util';
import { baseChartOptions, cssVar } from '../shared/chart-theme';
import { Stepper } from '../shared/stepper';

type Row = ReturnType<Stats['gtRows']>[number];

@Component({
    selector: 'app-tests',
    imports: [NgTemplateOutlet, RouterLink, FormsModule, ChartModule, InputTextModule, TextareaModule, Stepper],
    template: `
        <div class="page kind-gt">
            <header class="page-head" [class.only-ipad]="!!selectedNo()">
                <div>
                    <h1>Grand tests</h1>
                    <p>{{ stats.gtSummary().attempted }} of 26 entered, marking +{{ settings().marksCorrect }} / −{{ settings().marksNegative }}</p>
                </div>
            </header>

            <div class="split" [class.has-detail]="!!selectedNo()">
                <div class="list">
                    <div class="only-phone" style="margin-bottom:18px">
                        <ng-container *ngTemplateOutlet="summary" />
                    </div>
                    <div class="group">
                        @for (r of stats.gtRows(); track r.plan.no) {
                            <a class="row" [routerLink]="['/tests', r.plan.no]" [class.selected]="r.plan.no === selectedNo()" [replaceUrl]="isWide()">
                                <span class="grow">
                                    <span class="title">{{ r.plan.no }}</span>
                                    <span class="sub" style="display:block">{{ r.plan.weekday }} {{ fmt(r.plan.date) }}, {{ cycleShort(r.plan.cycle) }}</span>
                                </span>
                                @switch (r.state) {
                                    @case ('done') {
                                        <span style="text-align:right">
                                            <span class="value" style="font-weight:600;color:var(--ink)">{{ r.score }}</span>
                                            @if (!r.result?.analysisDone) {
                                                <span class="sub" style="display:block;color:var(--warn)">Analysis due</span>
                                            } @else if (r.delta != null) {
                                                <span class="sub tnum" style="display:block" [style.color]="r.delta >= 0 ? 'var(--good)' : 'var(--bad)'">{{ r.delta >= 0 ? '▲' : '▼' }} {{ abs(r.delta) }}</span>
                                            }
                                        </span>
                                    }
                                    @case ('today') { <span class="chip">Today</span> }
                                    @case ('missing') { <span class="chip warn">Not entered</span> }
                                    @default { <span class="value muted">Upcoming</span> }
                                }
                                <i class="pi pi-chevron-right chev only-phone"></i>
                            </a>
                        }
                    </div>
                </div>

                <div class="detail">
                    @if (selectedRow(); as r) {
                        <a routerLink="/tests" class="back-link only-phone"><i class="pi pi-chevron-left" style="font-size:13px"></i> Grand tests</a>
                        <div class="page-head" style="padding-top:4px">
                            <div>
                                <h1>{{ r.plan.no }}</h1>
                                <p>{{ r.plan.weekday }} {{ fmt(r.plan.date) }}, {{ r.plan.cycle.replace(' – ', ' ') }}</p>
                            </div>
                            <div class="actions">
                                <button class="icon-btn" (click)="step(-1)" [disabled]="idx() <= 0" aria-label="Previous test"><i class="pi pi-chevron-up"></i></button>
                                <button class="icon-btn" (click)="step(1)" [disabled]="idx() >= 25" aria-label="Next test"><i class="pi pi-chevron-down"></i></button>
                            </div>
                        </div>

                        <section class="hero-day kind-gt">
                            <div class="targets" style="margin-top:0;border-top:0;padding-top:0">
                                <div><b>{{ liveScore() ?? '–' }}</b><span>Score / {{ maxScore() }}</span></div>
                                <div><b>{{ liveAccuracy() }}</b><span>Accuracy</span></div>
                                <div><b>{{ unattempted() ?? '–' }}</b><span>Unattempted</span></div>
                                <div><b>{{ mistakeTotal() }}</b><span>Mistakes</span></div>
                            </div>
                        </section>

                        <h3 class="group-title" style="margin-top:22px">
                            <span>Result</span>
                            <span class="save-state">{{ saved() ? (store.pending() ? 'Saved on this device' : 'Saved') : '' }}</span>
                        </h3>
                        <div class="group pad">
                            <div class="fields three">
                                <div class="field">
                                    <label for="gt-c">Correct</label>
                                    <app-stepper inputId="gt-c" label="Correct" [max]="settings().questionsPerGt" [value]="form().correct" (changed)="set('correct', $event)" />
                                </div>
                                <div class="field">
                                    <label for="gt-i">Incorrect</label>
                                    <app-stepper inputId="gt-i" label="Incorrect" [max]="settings().questionsPerGt" [value]="form().incorrect" (changed)="set('incorrect', $event)" />
                                </div>
                                <div class="field full-phone">
                                    <label for="gt-r">Rank or percentile</label>
                                    <input pInputText id="gt-r" [ngModel]="form().rank" (ngModelChange)="set('rank', $event, 800)" placeholder="e.g. 4,210" />
                                </div>
                            </div>
                        </div>

                        <h3 class="group-title" style="margin-top:22px">Why the marks were lost</h3>
                        <div class="group pad">
                            <div class="fields three">
                                @for (m of mistakes; track m.key) {
                                    <div class="field">
                                        <label [for]="'gt-' + m.key">{{ m.label }}</label>
                                        <app-stepper [inputId]="'gt-' + m.key" [label]="m.label" [max]="settings().questionsPerGt" [value]="$any(form()[m.key])" (changed)="set(m.key, $event)" />
                                    </div>
                                }
                            </div>
                        </div>

                        <h3 class="group-title" style="margin-top:22px">Analysis</h3>
                        <div class="group pad">
                            <div class="field">
                                <label id="gt-ad">Analysis completed?</label>
                                <div class="segmented" role="radiogroup" aria-labelledby="gt-ad">
                                    <button type="button" role="radio" class="yes" [class.on]="form().analysisDone" [attr.aria-checked]="form().analysisDone" (click)="set('analysisDone', true, 0)">Yes, analysed</button>
                                    <button type="button" role="radio" [class.on]="!form().analysisDone" [attr.aria-checked]="!form().analysisDone" (click)="set('analysisDone', false, 0)">Not yet</button>
                                </div>
                            </div>
                            <div class="field mt">
                                <label for="gt-w">Weak subjects</label>
                                <input pInputText id="gt-w" [ngModel]="form().weakSubjects" (ngModelChange)="set('weakSubjects', $event, 800)" placeholder="e.g. PSM, Pharmacology" />
                            </div>
                            <div class="field mt">
                                <label for="gt-a">Action points</label>
                                <textarea pTextarea id="gt-a" rows="3" [autoResize]="true" [ngModel]="form().actionPoints" (ngModelChange)="set('actionPoints', $event, 800)" placeholder="Three things to fix before the next test"></textarea>
                            </div>
                        </div>
                        <p class="muted" style="font-size:13px;margin:12px 4px">Log individual wrong questions in the <a routerLink="/notebook" style="color:var(--accent);font-weight:600">error notebook</a>.</p>
                    } @else {
                        <div class="only-ipad"><ng-container *ngTemplateOutlet="summary" /></div>
                    }
                </div>
            </div>
        </div>

        <ng-template #summary>
            <div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))">
                <div class="tile"><span class="k">Average score</span><span class="v">{{ round(stats.gtSummary().average) }}</span><span class="h">out of {{ stats.gtSummary().maxScore }}</span></div>
                <div class="tile"><span class="k">Best score</span><span class="v">{{ stats.gtSummary().best ?? '–' }}</span><span class="h">out of {{ stats.gtSummary().maxScore }}</span></div>
                <div class="tile"><span class="k">Latest accuracy</span><span class="v">{{ pctFn(stats.gtSummary().latest?.accuracy) }}</span><span class="h">correct ÷ attempted</span></div>
                <div class="tile"><span class="k">Trend</span><span class="v">{{ trendText() }}</span><span class="h">latest vs previous</span></div>
            </div>
            <h3 class="group-title" style="margin-top:22px">Score by test</h3>
            <div class="group pad">
                @if (stats.gtSummary().attempted > 0) {
                    <div class="chart-box"><p-chart type="line" [data]="chartData()" [options]="chartOptions()" height="100%" /></div>
                } @else {
                    <div class="empty"><i class="pi pi-chart-line"></i>Scores appear here after the first grand test on 21 January.</div>
                }
            </div>
            @if (stats.gtSummary().next; as n) {
                <a class="group row mt" [routerLink]="['/tests', n.plan.no]" style="display:flex">
                    <span class="dot"></span>
                    <span class="grow"><span class="title">Next: {{ n.plan.no }}</span><span class="sub" style="display:block">{{ n.plan.weekday }} {{ fmt(n.plan.date) }}</span></span>
                    <i class="pi pi-chevron-right chev"></i>
                </a>
            }
        </ng-template>
    `,
    styles: [`@media (max-width: 767.98px) { .full-phone { grid-column: 1 / -1; } }`]
})
export class TestsPage {
    store = inject(Store);
    stats = inject(Stats);
    private theme = inject(ThemeService);
    private route = inject(ActivatedRoute);
    private router = inject(Router);

    mistakes = GT_MISTAKES;
    selectedNo = toSignal(this.route.paramMap.pipe(map((p) => p.get('no'))), { initialValue: null });
    settings = computed(() => this.store.data().settings);
    selectedRow = computed<Row | null>(() => this.stats.gtRows().find((r) => r.plan.no === this.selectedNo()) ?? null);
    idx = computed(() => this.stats.gtRows().findIndex((r) => r.plan.no === this.selectedNo()));
    maxScore = computed(() => this.settings().questionsPerGt * this.settings().marksCorrect);

    form = signal<GtResult>(this.blank(''));
    saved = signal(false);
    private dirty: Partial<GtResult> = {};
    private dirtyNo: string | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;

    constructor() {
        effect(() => {
            const no = this.selectedNo();
            untracked(() => {
                this.flush();
                this.form.set(no ? { ...this.blank(no), ...(this.store.data().gts[no] ?? {}) } : this.blank(''));
                this.saved.set(false);
            });
        });
    }

    liveScore = computed(() => gtScore(this.form(), this.settings()));
    liveAccuracy = computed(() => pct(gtAccuracy(this.form())));
    unattempted = computed(() => {
        const f = this.form();
        return f.correct == null ? null : this.settings().questionsPerGt - f.correct - (f.incorrect ?? 0);
    });
    mistakeTotal = computed(() => GT_MISTAKES.reduce((s, m) => s + (Number(this.form()[m.key]) || 0), 0));

    trendText = computed(() => {
        const t = this.stats.gtSummary().trend;
        if (t == null) return '–';
        return t > 0 ? `▲ ${t}` : t < 0 ? `▼ ${-t}` : 'Level';
    });

    chartData = computed(() => {
        this.theme.mode();
        const rows = this.stats.gtRows().filter((r) => r.score != null);
        const gt = cssVar('--gt');
        return {
            labels: rows.map((r) => r.plan.no.replace('GT-', 'GT ')),
            datasets: [
                { label: 'Score', data: rows.map((r) => r.score), borderColor: gt, backgroundColor: gt, tension: 0.3, pointRadius: 4 },
                {
                    label: 'Accuracy %',
                    data: rows.map((r) => Math.round((r.accuracy ?? 0) * 100)),
                    borderColor: cssVar('--ink-3'),
                    backgroundColor: cssVar('--ink-3'),
                    borderDash: [4, 4],
                    pointRadius: 3,
                    yAxisID: 'y1'
                }
            ]
        };
    });

    chartOptions = computed(() => {
        this.theme.mode();
        const o = baseChartOptions() as { scales: Record<string, unknown> };
        o.scales['y1'] = { position: 'right', min: 0, max: 100, ticks: { color: cssVar('--ink-3'), font: { size: 11 } }, grid: { display: false }, border: { display: false } };
        return o;
    });

    fmt = (iso: string) => fmtDate(iso);
    pctFn = (v: number | null | undefined) => pct(v);
    round = (v: number | null) => (v == null ? '–' : Math.round(v));
    abs = Math.abs;
    cycleShort = (c: string) => c.split(' – ')[0];
    isWide = () => window.matchMedia('(min-width: 768px)').matches;

    set<K extends keyof GtResult>(key: K, value: GtResult[K], delay = 400) {
        const f = { ...this.form(), [key]: value };
        const q = this.settings().questionsPerGt;
        if ((f.correct ?? 0) + (f.incorrect ?? 0) > q) {
            this.store.loadError.set(`Correct + incorrect can’t be more than ${q}.`);
            return;
        }
        this.form.set(f);
        this.dirty[key] = value;
        this.dirtyNo = this.selectedNo();
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush(), delay);
    }

    private flush() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        if (this.dirtyNo && Object.keys(this.dirty).length) {
            this.store.saveGt(this.dirtyNo, this.dirty);
            this.saved.set(true);
        }
        this.dirty = {};
    }

    step(d: number) {
        const rows = this.stats.gtRows();
        const r = rows[this.idx() + d];
        if (r) this.router.navigate(['/tests', r.plan.no], { replaceUrl: true });
    }

    private blank(no: string): GtResult {
        return { no, correct: null, incorrect: null, rank: null, conceptual: null, knowledgeGap: null, silly: null, incorrectGuess: null, misinterpretation: null, timeMgmt: null, weakSubjects: null, analysisDone: false, actionPoints: null };
    }
}
