import { Component, computed, inject, signal } from '@angular/core';
import { Store } from '../core/store.service';

/** The "Plan and Schedule" sheet: daily time-slots, the four cycles and how the plan works. */
@Component({
    selector: 'app-guide',
    template: `
        <div class="page">
            <header class="page-head">
                <div>
                    <h1>Routine</h1>
                    <p>Suggested time-slots. Shift the whole day if you are an early or late riser.</p>
                </div>
            </header>

            <div class="two-col">
                <div>
                    <div class="segmented" role="tablist" aria-label="Day type">
                        @for (s of schedule(); track s.name; let i = $index) {
                            <button type="button" role="tab" [class.on]="tab() === i" [attr.aria-selected]="tab() === i" (click)="tab.set(i)">{{ shortName(s.name) }}</button>
                        }
                    </div>
                    @if (schedule()[tab()]; as s) {
                        <h3 class="group-title" style="margin-top:18px">{{ prettyName(s.name) }}</h3>
                        <div class="group timeline">
                            @for (slot of s.slots; track $index) {
                                <div class="slot" [class.now]="isNow(slot.time)">
                                    <time>{{ slot.time }}</time>
                                    <div>
                                        {{ slot.activity }}
                                        @if (slot.duration && slot.duration !== '—') {
                                            <span class="muted" style="font-size:13px">, {{ slot.duration }}</span>
                                        }
                                    </div>
                                </div>
                            }
                        </div>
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

                    <h3 class="group-title" style="margin-top:22px">Every night and after each test</h3>
                    <div class="group pad prose">
                        @for (h of howto(); track $index) {
                            <p>{{ h }}</p>
                        }
                    </div>

                    <h3 class="group-title" style="margin-top:22px">How the plan was built</h3>
                    <div class="group pad prose">
                        @for (a of assumptions(); track $index) {
                            <p>{{ a }}</p>
                        }
                    </div>
                </div>
            </div>
        </div>
    `
})
export class GuidePage {
    private store = inject(Store);
    tab = signal(0);
    schedule = computed(() => this.store.plan()?.schedule ?? []);
    cycles = computed(() => this.store.plan()?.cycles ?? []);
    assumptions = computed(() => this.store.plan()?.assumptions ?? []);
    // The workbook's tips mention sheet names; reword them for the app.
    howto = computed(() =>
        (this.store.plan()?.howto ?? [])
            .filter((h) => !h.startsWith('PRINTING'))
            .map((h) =>
                h
                    .replace('Daily Progress Tracker', 'Today → tonight’s log')
                    .replace('Grand Test Tracker', 'Grand tests')
                    .replace('Subject Revision Tracker', 'Subjects')
                    .replace(/Master Calendar status and the Monthly Calendar ☐ update themselves\./, 'The plan and calendar update themselves.')
            )
    );

    /** 'STUDY DAY – 10 h' → 'Study day, 10 hours' */
    prettyName(n: string) {
        const [a, b] = n.split(' – ');
        const name = a.charAt(0) + a.slice(1).toLowerCase();
        return b ? `${name}, ${b.replace(' h', ' hours')}` : name;
    }

    shortName(n: string) {
        return n.startsWith('STUDY') ? 'Study day' : n.startsWith('GRAND') ? 'Test day' : 'Buffer day';
    }

    isNow(time: string) {
        const m = time.match(/(\d{2}):(\d{2})–(\d{2}):(\d{2})/);
        if (!m) return false;
        const d = new Date();
        const mins = d.getHours() * 60 + d.getMinutes();
        return mins >= +m[1] * 60 + +m[2] && mins < +m[3] * 60 + +m[4];
    }
}
