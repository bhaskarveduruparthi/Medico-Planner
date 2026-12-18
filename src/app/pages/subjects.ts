import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { PlanSubject, SubjectState } from '../core/models';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { SUBJECT_ABBR, fmtDate } from '../core/util';

const NEXT: Record<SubjectState, SubjectState> = { 'Not Started': 'In Progress', 'In Progress': 'Completed', Completed: 'Not Started' };

/** Subject Revision Tracker: 19 subjects × 4 revisions. Tap a cell to move it along. */
@Component({
    selector: 'app-subjects',
    imports: [FormsModule, InputTextModule],
    template: `
        <div class="page">
            <header class="page-head">
                <div>
                    <h1>Subjects</h1>
                    <p>Tap a revision to move it from not started to in progress to done</p>
                </div>
            </header>

            <div class="tiles" style="grid-template-columns:repeat(4,minmax(0,1fr))">
                @for (r of stats.revisionProgress(); track r.rev) {
                    <div class="tile" [class]="'tile kind-r' + r.rev" style="min-height:84px">
                        <span class="k">R{{ r.rev }}</span>
                        <span class="v" style="font-size:22px">{{ r.done }}<span class="muted" style="font-size:14px;font-weight:500">/19</span></span>
                        <span class="bar-track" style="margin-top:6px"><i [style.width.%]="r.pct * 100"></i></span>
                    </div>
                }
            </div>

            <div class="group mt">
                <table class="matrix">
                    <thead>
                        <tr>
                            <th>Subject</th>
                            <th class="kind-r1">R1</th>
                            <th class="kind-r2">R2</th>
                            <th class="kind-r3">R3</th>
                            <th class="kind-r4">R4</th>
                        </tr>
                    </thead>
                    <tbody>
                        @for (s of subjects(); track s.name) {
                            <tr>
                                <td>
                                    <div class="sname"><span class="only-phone">{{ abbr(s.name) }}</span><span class="only-ipad">{{ s.name }}</span></div>
                                    <div class="sgroup only-ipad">{{ s.group }}</div>
                                </td>
                                @for (rev of revs; track rev) {
                                    @let st = store.subjectStatus(s.name, rev);
                                    <td [class]="'kind-r' + rev">
                                        <button
                                            type="button"
                                            class="state-btn"
                                            [class.prog]="st.status === 'In Progress'"
                                            [class.done]="st.status === 'Completed'"
                                            (click)="tap(s, rev)"
                                            (pointerdown)="pressStart(s, rev)"
                                            (pointerup)="pressEnd()"
                                            (pointerleave)="pressEnd()"
                                            (contextmenu)="$event.preventDefault()"
                                            [attr.aria-label]="s.name + ' revision ' + rev + ': ' + st.status"
                                        >
                                            @if (st.status === 'Completed') {
                                                <span>Done</span><small>{{ st.completedOn ? fmt(st.completedOn) : '' }}</small>
                                            } @else if (st.status === 'In Progress') {
                                                <span>Doing</span>
                                            } @else {
                                                <small class="only-ipad">{{ s.windows[rev - 1] }}</small>
                                                <span class="only-phone">–</span>
                                            }
                                        </button>
                                    </td>
                                }
                            </tr>
                        }
                    </tbody>
                </table>
            </div>

            @if (editing(); as e) {
                <h3 class="group-title" style="margin-top:22px">Completion date for {{ e.subject }}, R{{ e.rev }}</h3>
                <div class="group pad" style="display:flex;gap:10px;align-items:center">
                    <input pInputText type="date" [ngModel]="e.date" (ngModelChange)="setDate($event)" aria-label="Completion date" style="flex:1" />
                    <button class="icon-btn" (click)="editing.set(null)" aria-label="Close"><i class="pi pi-check"></i></button>
                </div>
            }
            <p class="muted" style="font-size:13px;margin:12px 4px">Marking a revision done stamps today’s date. Press and hold a done cell to change the date.</p>
        </div>
    `
})
export class SubjectsPage {
    store = inject(Store);
    stats = inject(Stats);
    revs = [1, 2, 3, 4];
    subjects = computed<PlanSubject[]>(() => this.store.plan()?.subjects ?? []);
    editing = signal<{ subject: string; rev: number; date: string | null } | null>(null);

    abbr = (n: string) => SUBJECT_ABBR[n] ?? n;
    fmt = (iso: string) => fmtDate(iso);

    private pressTimer: ReturnType<typeof setTimeout> | null = null;
    private longPressed = false;

    pressStart(s: PlanSubject, rev: number) {
        this.longPressed = false;
        this.pressEnd();
        this.pressTimer = setTimeout(() => {
            this.longPressed = true;
            this.editDate(s, rev);
        }, 550);
    }

    pressEnd() {
        if (this.pressTimer) clearTimeout(this.pressTimer);
        this.pressTimer = null;
    }

    tap(s: PlanSubject, rev: number) {
        if (this.longPressed) {
            this.longPressed = false;
            return;
        }
        this.cycle(s, rev);
    }

    cycle(s: PlanSubject, rev: number) {
        const cur = this.store.subjectStatus(s.name, rev);
        const next = NEXT[cur.status];
        this.store.saveSubject(s.name, rev, next, next === 'Completed' ? this.store.today() : null);
        if (this.editing()?.subject === s.name && this.editing()?.rev === rev) this.editing.set(null);
    }

    editDate(s: PlanSubject, rev: number) {
        const cur = this.store.subjectStatus(s.name, rev);
        if (cur.status !== 'Completed') return;
        this.editing.set({ subject: s.name, rev, date: cur.completedOn });
    }

    setDate(v: string) {
        const e = this.editing();
        if (!e || !v) return;
        this.editing.set({ ...e, date: v });
        this.store.saveSubject(e.subject, e.rev, 'Completed', v);
    }
}
