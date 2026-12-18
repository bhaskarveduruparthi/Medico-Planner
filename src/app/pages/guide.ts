import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { map } from 'rxjs';
import { ROUTINE_DAYS, Routine, RoutineDay, RoutineSlot, defaultRoutine, isNowSlot, routineSpan, slotDuration, slotTime, sortSlots } from '../core/routine';
import { Store } from '../core/store.service';
import { uuid } from '../core/util';

/** Her daily routine for study, test and buffer days. View it, or edit times and activities. */
@Component({
    selector: 'app-guide',
    imports: [InputTextModule],
    template: `
        <div class="page">
            <header class="page-head">
                <div>
                    <h1>Routine</h1>
                    <p>Your timings for each kind of day. Today’s plan follows them.</p>
                </div>
                <div class="actions">
                    <button type="button" class="pill-btn" [class.on]="editing()" (click)="editing.set(!editing())">{{ editing() ? 'Done' : 'Edit' }}</button>
                </div>
            </header>

            <div class="two-col">
                <div>
                    <div class="segmented" role="tablist" aria-label="Day type">
                        @for (d of days; track d.key) {
                            <button type="button" role="tab" [class.on]="tab() === d.key" [attr.aria-selected]="tab() === d.key" (click)="tab.set(d.key)">{{ d.label }}</button>
                        }
                    </div>

                    <h3 class="group-title" style="margin-top:18px">
                        <span>{{ dayLabel() }}</span>
                        <span class="tnum">{{ span() }}{{ span() ? ', ' : '' }}{{ slots().length }} slots</span>
                    </h3>

                    @if (!editing()) {
                        <div class="group timeline">
                            @for (s of slots(); track s.id) {
                                <div class="slot" [class.now]="isNow(s)">
                                    <time>{{ time(s) || '—' }}</time>
                                    <div>
                                        {{ s.activity || 'Untitled' }}
                                        @if (duration(s); as d) {
                                            <span class="muted" style="font-size:13px">, {{ d }}</span>
                                        }
                                        @if (s.tag) {
                                            <span class="chip quiet" style="margin-left:6px;height:22px;font-size:12px">{{ s.tag === 's1' ? 'Session 1 subjects' : 'Session 2 subjects' }}</span>
                                        }
                                    </div>
                                </div>
                            } @empty {
                                <div class="empty"><i class="pi pi-clock"></i>No slots yet. Tap Edit to add your timings.</div>
                            }
                        </div>
                        @if (edited()) {
                            <p class="muted" style="font-size:13px;margin:12px 4px">Edited by you. The original timings are one tap away under Edit.</p>
                        }
                    } @else {
                        <div class="group">
                            @for (s of slots(); track s.id; let i = $index) {
                                <div class="slot-edit">
                                    <div class="slot-times">
                                        <input class="p-inputtext time-in" type="time" [value]="s.start ?? ''" (change)="setTime(i, 'start', $any($event.target).value)" [attr.aria-label]="'Start of ' + (s.activity || 'slot')" />
                                        <span class="muted">to</span>
                                        <input class="p-inputtext time-in" type="time" [value]="s.end ?? ''" (change)="setTime(i, 'end', $any($event.target).value)" [attr.aria-label]="'End of ' + (s.activity || 'slot')" />
                                        <span class="muted tnum only-ipad" style="font-size:13px">{{ duration(s) }}</span>
                                        <button type="button" class="icon-btn" (click)="remove(i)" [attr.aria-label]="'Delete ' + (s.activity || 'slot')"><i class="pi pi-trash" style="color:var(--bad)"></i></button>
                                    </div>
                                    @if (!s.start) {
                                        <input pInputText [value]="s.label ?? ''" (change)="setField(i, 'label', $any($event.target).value)" placeholder="When, e.g. Evening" aria-label="When" style="margin-top:8px" />
                                    }
                                    <input pInputText [value]="s.activity" (change)="setField(i, 'activity', $any($event.target).value)" placeholder="What happens, e.g. MCQs + PYQs" aria-label="Activity" style="margin-top:8px" />

                                    @if (tab() === 'study') {
                                        <label class="tag-row">
                                            <span class="muted" style="font-size:13px">Day’s subjects here</span>
                                            <select class="native-select tag-select" [value]="s.tag ?? ''" (change)="setTag(i, $any($event.target).value || null)">
                                                <option value="">None</option>
                                                <option value="s1">Session 1</option>
                                                <option value="s2">Session 2</option>
                                            </select>
                                        </label>
                                    }
                                </div>
                            }
                            <button type="button" class="row" (click)="add()">
                                <i class="pi pi-plus" style="color:var(--accent)"></i>
                                <span class="grow title" style="color:var(--accent)">Add a slot</span>
                            </button>
                        </div>
                        <div class="btn-row mt">
                            <button type="button" class="pill-btn" (click)="resetDay()">Put back the original {{ dayLabel().toLowerCase() }}</button>
                        </div>
                        <p class="muted" style="font-size:13px;margin:12px 4px">Changes save as you go. Slots sort themselves by start time.</p>
                    }
                </div>

                <div>
                    <h3 class="group-title">Revision cycles</h3>
                    <div class="group">
                        @for (c of cycles(); track c.name; let i = $index) {
                            <div class="row" [class]="'row kind-r' + (i + 1)" style="cursor:default;align-items:flex-start">
                                <span class="dot" style="margin-top:7px"></span>
                                <span class="grow">
                                    <span class="title">{{ c.name }}</span>
                                    <span class="sub" style="display:block">{{ c.dates }}, {{ c.gts }}</span>
                                    <span style="display:block;font-size:14px;margin-top:4px;color:var(--ink-2)">{{ c.focus }}</span>
                                </span>
                            </div>
                        }
                    </div>
                </div>
            </div>
        </div>
    `,
    styles: [
        `
            .pill-btn { height: 36px; padding: 0 16px; border-radius: 18px; border: 0; background: var(--card); color: var(--ink); font-weight: 600; cursor: pointer; box-shadow: 0 0 0 1px var(--line); }
            .pill-btn.on { background: var(--ink); color: var(--paper); box-shadow: none; }
            .slot-edit { padding: 12px 16px; position: relative; }
            .slot-edit + .slot-edit, .slot-edit + .row { border-top: 0.5px solid var(--line); }
            .slot-times { display: flex; align-items: center; gap: 8px; }
            .time-in { flex: 1 1 0; min-width: 0; max-width: 150px; text-align: center; font-variant-numeric: tabular-nums; }
            .slot-times .icon-btn { margin-left: auto; flex-shrink: 0; }
            .tag-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 8px; }
            .tag-select { width: auto; min-height: 34px; padding-top: 4px; padding-bottom: 4px; font-size: 15px !important; }
        `
    ]
})
export class GuidePage {
    store = inject(Store);
    private route = inject(ActivatedRoute);

    days = ROUTINE_DAYS;
    private q = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('day') as RoutineDay | null)), { initialValue: null });
    tab = signal<RoutineDay>(this.q() && ['study', 'test', 'buffer'].includes(this.q()!) ? this.q()! : 'study');
    editing = signal(false);

    dayLabel = computed(() => ROUTINE_DAYS.find((d) => d.key === this.tab())!.label);
    slots = computed<RoutineSlot[]>(() => this.store.routine()?.[this.tab()] ?? []);
    span = computed(() => routineSpan(this.slots()));
    edited = computed(() => this.store.routineEdited());
    cycles = computed(() => this.store.plan()?.cycles ?? []);

    time = slotTime;
    duration = slotDuration;
    isNow = (s: RoutineSlot) => isNowSlot(s);

    private update(change: (slots: RoutineSlot[]) => RoutineSlot[]) {
        const current = this.store.routine();
        if (!current) return;
        const next: Routine = structuredClone(current);
        next[this.tab()] = sortSlots(change(structuredClone(next[this.tab()])));
        this.store.saveRoutine(next);
    }

    setTime(i: number, which: 'start' | 'end', value: string) {
        this.update((s) => {
            s[i][which] = value || null;
            if (which === 'start' && value) s[i].label = null;
            return s;
        });
    }

    setField(i: number, which: 'activity' | 'label', value: string) {
        this.update((s) => {
            if (which === 'label') s[i].label = value.trim() || null;
            else s[i].activity = value.trim();
            return s;
        });
    }

    setTag(i: number, tag: 's1' | 's2' | null) {
        this.update((s) => {
            // Each session's subjects show in one slot only.
            if (tag) s.forEach((x) => x.tag === tag && (x.tag = null));
            s[i].tag = tag;
            return s;
        });
    }

    add() {
        this.update((s) => {
            const last = [...s].reverse().find((x) => x.end || x.start);
            s.push({ id: uuid(), start: last?.end ?? last?.start ?? null, end: null, label: null, activity: '', tag: null });
            return s;
        });
    }

    remove(i: number) {
        this.update((s) => s.filter((_, k) => k !== i));
    }

    resetDay() {
        const plan = this.store.plan();
        const current = this.store.routine();
        if (!plan || !current) return;
        if (!confirm(`Put the ${this.dayLabel().toLowerCase()} back to the original timings?`)) return;
        const original = defaultRoutine(plan);
        const next: Routine = { ...structuredClone(current), [this.tab()]: original[this.tab()] };
        const same = (['study', 'test', 'buffer'] as RoutineDay[]).every((k) => JSON.stringify(next[k]) === JSON.stringify(original[k]));
        this.store.saveRoutine(same ? null : next);
    }
}
