import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlanDay } from '../core/models';
import { Store } from '../core/store.service';
import { ROUTINE_DAYS, isNowSlot, routineDayOf, sessionContent, slotTime } from '../core/routine';
import { REV_NAMES, dayKind, fmtDate, topicSections } from '../core/util';

/** What the plan says for one day: subjects, targets, blocks to tick, sessions and topics. */
@Component({
    selector: 'app-day-plan',
    imports: [RouterLink],
    template: `
        @let d = day();
        <section class="hero-day" [class]="'hero-day kind-' + kind()">
            <div class="meta">
                <span class="chip">{{ revName() }}</span>
                @if (d.dayType !== 'Study') {
                    <span class="chip">{{ d.gt ?? d.dayType }}</span>
                }
                @if (status(); as s) {
                    <span class="chip" [class.good]="s === 'Yes'" [class.warn]="s === 'Partial'" [class.bad]="s === 'No'">{{ s === 'Yes' ? 'Done' : s === 'Partial' ? 'Partly done' : 'Not done' }}</span>
                }
            </div>
            <h2>{{ d.subjects }}</h2>
            <div class="when">{{ when() }}</div>
            <div class="targets">
                <div><b>{{ d.mcqTarget }}</b><span>MCQs</span></div>
                <div><b>{{ d.pyqTarget }}</b><span>PYQs</span></div>
                <div><b>{{ d.imageTarget }}</b><span>Image Qs</span></div>
                <div><b>{{ d.plannedHours }}</b><span>Hours</span></div>
            </div>
        </section>

        @if (d.blocks.length) {
            <h3 class="group-title" style="margin-top:22px">
                <span>Study blocks</span><span class="tnum">{{ doneBlocks() }} of {{ d.blocks.length }}</span>
            </h3>
            <div class="group" [class]="'group kind-' + kind()">
                @for (b of d.blocks; track b.i) {
                    <button type="button" class="row" (click)="toggle(b.i)" [attr.aria-pressed]="isDone(b.i)">
                        <span class="check" [class.on]="isDone(b.i)"><i class="pi pi-check"></i></span>
                        <span class="grow">
                            <span class="title" [style.text-decoration]="isDone(b.i) ? 'line-through' : null" [style.color]="isDone(b.i) ? 'var(--ink-3)' : null">{{ b.topics }}</span>
                            <span class="sub" style="display:block">{{ b.subject }}, {{ b.hours }} h</span>
                        </span>
                    </button>
                }
            </div>
        }

        @if (d.gt) {
            <a class="group row mt" [routerLink]="['/tests', d.gt]" style="display:flex">
                <span class="dot kind-gt"></span>
                <span class="grow"><span class="title">Enter {{ d.gt }} marks</span><span class="sub" style="display:block">Correct and incorrect answers</span></span>
                <i class="pi pi-chevron-right chev"></i>
            </a>
        }

        <h3 class="group-title" style="margin-top:22px">
            <span>{{ routineTitle() }}</span>
            <a [routerLink]="['/guide']" [queryParams]="{ day: routineKey() }" style="color:var(--accent);font-weight:600">Edit times</a>
        </h3>
        <div class="group timeline">
            @for (s of slots(); track $index) {
                <div class="slot" [class.now]="s.now">
                    <time>{{ s.time || '—' }}</time>
                    <div>
                        {{ s.text }}
                        @if (s.extra) {
                            <span style="display:block;font-weight:600;color:color-mix(in srgb, var(--accent) 85%, var(--ink))">{{ s.extra }}</span>
                        }
                    </div>
                </div>
            }
            @if (d.gtAnalysis && !d.gt) {
                <div class="slot">
                    <time>Note</time>
                    <div>{{ d.gtAnalysis }}</div>
                </div>
            }
        </div>

        <h3 class="group-title" style="margin-top:22px">Topics to revise</h3>
        <div class="group pad">
            @for (sec of sections(); track $index) {
                <div class="topic-sec">
                    @if (sec.title) {
                        <h4>{{ sec.title }}</h4>
                    }
                    @if (sec.items.length > 1) {
                        <ul>
                            @for (it of sec.items; track $index) {
                                <li>{{ it }}</li>
                            }
                        </ul>
                    } @else {
                        <div style="font-size:15px">{{ sec.items[0] }}</div>
                    }
                </div>
            }
            @if (d.remarks) {
                <p class="muted" style="margin:12px 0 0;font-size:14px">{{ d.remarks }}</p>
            }
        </div>
    `
})
export class DayPlan {
    private store = inject(Store);
    day = input.required<PlanDay>();

    kind = computed(() => dayKind(this.day()));
    revName = computed(() => REV_NAMES[this.day().rev]);
    progress = computed(() => this.store.data().progress[this.day().date]);
    status = computed(() => this.progress()?.status ?? null);
    doneBlocks = computed(() => this.progress()?.blocksDone?.length ?? 0);

    when = computed(() => {
        const d = this.day();
        const t = this.store.today();
        const rel = d.date === t ? 'Today, ' : '';
        return `${rel}${d.weekday} ${fmtDate(d.date)}, day ${d.dayNo} of 125`;
    });

    sections = computed(() => topicSections(this.day().topics));

    routineKey = computed(() => routineDayOf(this.day()));
    routineTitle = computed(() => `${ROUTINE_DAYS.find((x) => x.key === this.routineKey())!.label} routine`);

    /** Her routine for this kind of day, with the day's subjects in the Session 1 / 2 slots. */
    slots = computed(() => {
        const day = this.day();
        const isToday = day.date === this.store.today();
        const content = sessionContent(day);
        return (this.store.routine()?.[this.routineKey()] ?? []).map((s) => ({
            time: slotTime(s),
            text: s.activity,
            extra: s.tag ? content[s.tag] : null,
            now: isToday && isNowSlot(s)
        }));
    });

    isDone(i: number) {
        return this.progress()?.blocksDone?.includes(i) ?? false;
    }

    toggle(i: number) {
        const cur = new Set(this.progress()?.blocksDone ?? []);
        if (cur.has(i)) cur.delete(i);
        else cur.add(i);
        this.store.saveProgress(this.day().date, { blocksDone: [...cur].sort((a, b) => a - b) });
    }
}
