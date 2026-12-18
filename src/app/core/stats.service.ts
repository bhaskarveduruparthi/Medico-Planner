import { Injectable, computed, inject } from '@angular/core';
import { GT_MISTAKES, GtResult, PlanDay } from './models';
import { Store } from './store.service';
import { addDays, completion, daysBetween, gtAccuracy, gtScore } from './util';

/** Everything the workbook's Dashboard sheet calculated, as live signals. */
@Injectable({ providedIn: 'root' })
export class Stats {
    private store = inject(Store);

    readonly days = computed(() => this.store.plan()?.days ?? []);

    readonly byDate = computed(() => {
        const m = new Map<string, PlanDay>();
        for (const d of this.days()) m.set(d.date, d);
        return m;
    });

    /** The plan day to show on Today: today if inside the plan, else first / last day. */
    readonly focusDay = computed(() => {
        const days = this.days();
        if (!days.length) return null;
        const t = this.store.today();
        return this.byDate().get(t) ?? (t < days[0].date ? days[0] : days[days.length - 1]);
    });

    readonly phase = computed<'before' | 'during' | 'after'>(() => {
        const plan = this.store.plan();
        const t = this.store.today();
        if (!plan) return 'before';
        if (t < plan.startDate) return 'before';
        if (t > plan.endDate) return 'after';
        return 'during';
    });

    readonly daysToStart = computed(() => {
        const plan = this.store.plan();
        return plan ? Math.max(0, daysBetween(this.store.today(), plan.startDate)) : 0;
    });

    readonly daysLeft = computed(() => {
        const plan = this.store.plan();
        return plan ? Math.max(0, daysBetween(this.store.today(), plan.examDate)) : 0;
    });

    readonly dayCompletion = computed(() => {
        const prog = this.store.data().progress;
        const m = new Map<string, number>();
        for (const d of this.days()) m.set(d.date, completion(d, prog[d.date]));
        return m;
    });

    readonly backlog = computed(() => {
        const t = this.store.today();
        const prog = this.store.data().progress;
        return this.days().filter((d) => d.date < t && prog[d.date]?.status !== 'Yes');
    });

    readonly hoursDone = computed(() => Object.values(this.store.data().progress).reduce((s, p) => s + (p.hours ?? 0), 0));
    readonly hoursPlanned = computed(() => this.days().reduce((s, d) => s + d.plannedHours, 0));

    readonly mcq = computed(() => {
        let att = 0;
        let cor = 0;
        for (const p of Object.values(this.store.data().progress)) {
            att += p.mcqAttempted ?? 0;
            cor += p.mcqCorrect ?? 0;
        }
        return { attempted: att, correct: cor, accuracy: att ? cor / att : null };
    });

    readonly gtRows = computed(() => {
        const plan = this.store.plan();
        const data = this.store.data();
        if (!plan) return [];
        let prev: number | null = null;
        return plan.gts.map((g) => {
            const r = data.gts[g.no] as GtResult | undefined;
            const score = gtScore(r, data.settings);
            const delta = score != null && prev != null ? score - prev : null;
            if (score != null) prev = score;
            const t = this.store.today();
            const state = r?.correct != null ? 'done' : g.date < t ? 'missing' : g.date === t ? 'today' : 'upcoming';
            return { plan: g, result: r ?? null, score, accuracy: gtAccuracy(r), delta, state };
        });
    });

    readonly gtSummary = computed(() => {
        const done = this.gtRows().filter((r) => r.score != null);
        const scores = done.map((r) => r.score as number);
        const s = this.store.data().settings;
        const latest = done.length ? done[done.length - 1] : null;
        const previous = done.length > 1 ? done[done.length - 2] : null;
        return {
            attempted: done.length,
            maxScore: s.questionsPerGt * s.marksCorrect,
            average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
            best: scores.length ? Math.max(...scores) : null,
            latest: latest ?? null,
            trend: latest && previous ? (latest.score as number) - (previous.score as number) : null,
            avgAccuracy: done.length ? done.reduce((a, r) => a + (r.accuracy ?? 0), 0) / done.length : null,
            pendingAnalysis: done.filter((r) => !r.result?.analysisDone).length,
            next: this.gtRows().find((r) => r.state === 'today' || r.state === 'upcoming') ?? null
        };
    });

    readonly mistakeTotals = computed(() =>
        GT_MISTAKES.map((m) => ({
            label: m.label,
            value: Object.values(this.store.data().gts).reduce((s, g) => s + (Number(g[m.key]) || 0), 0)
        }))
    );

    readonly revisionProgress = computed(() => {
        const subs = this.store.data().subjects;
        return [1, 2, 3, 4].map((rev) => {
            const done = subs.filter((s) => s.rev === rev && s.status === 'Completed').length;
            const prog = subs.filter((s) => s.rev === rev && s.status === 'In Progress').length;
            return { rev, done, inProgress: prog, pct: done / 19 };
        });
    });

    readonly subjectRevisionsDone = computed(() => this.revisionProgress().reduce((s, r) => s + r.done, 0));

    readonly subjectsFullyDone = computed(() => {
        const subs = this.store.data().subjects.filter((s) => s.status === 'Completed');
        const count = new Map<string, number>();
        for (const s of subs) count.set(s.subject, (count.get(s.subject) ?? 0) + 1);
        return [...count.values()].filter((n) => n === 4).length;
    });

    readonly openErrors = computed(() => this.store.data().errors.filter((e) => !e.resolved));

    /** Weekly planned vs effective hours, weeks starting Saturday 16 Jan like the workbook. */
    readonly weeks = computed(() => {
        const plan = this.store.plan();
        if (!plan) return [];
        const prog = this.store.data().progress;
        const out: { label: string; start: string; planned: number; actual: number; mcqs: number; correct: number }[] = [];
        let start = plan.startDate;
        let i = 1;
        while (start <= plan.endDate) {
            const end = addDays(start, 6);
            const days = this.days().filter((d) => d.date >= start && d.date <= end);
            out.push({
                label: `W${i}`,
                start,
                planned: days.reduce((s, d) => s + d.plannedHours, 0),
                actual: days.reduce((s, d) => s + (prog[d.date]?.hours ?? 0), 0),
                mcqs: days.reduce((s, d) => s + (prog[d.date]?.mcqAttempted ?? 0), 0),
                correct: days.reduce((s, d) => s + (prog[d.date]?.mcqCorrect ?? 0), 0)
            });
            start = addDays(start, 7);
            i++;
        }
        return out;
    });
}
