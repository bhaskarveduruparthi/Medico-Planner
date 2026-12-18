import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TextareaModule } from 'primeng/textarea';
import { DayProgress, DayStatus, PlanDay } from '../core/models';
import { Store } from '../core/store.service';
import { completion, pct } from '../core/util';
import { Stepper } from './stepper';

type Form = Pick<DayProgress, 'mcqAttempted' | 'mcqCorrect' | 'pyqDone' | 'imageDone' | 'hours' | 'topicsCompleted' | 'remarks' | 'status'>;

/** The nightly log (Daily Progress Tracker row). Saves itself as she types. */
@Component({
    selector: 'app-day-log',
    imports: [FormsModule, TextareaModule, Stepper, RouterLink],
    template: `
        @let d = day();
        <h3 class="group-title">
            <span>{{ title() }}</span>
            <span class="save-state" aria-live="polite">
                @if (saveState() === 'saving') {
                    <i class="pi pi-spin pi-spinner" style="font-size:12px"></i> Saving
                } @else if (saveState() === 'saved') {
                    @if (store.pending() > 0) {
                        <i class="pi pi-cloud" style="font-size:12px"></i> Saved on this device
                    } @else {
                        <i class="pi pi-check" style="font-size:12px"></i> Saved
                    }
                }
            </span>
        </h3>
        <div class="group pad">
            <div class="field">
                <label id="st-{{ d.date }}">Revision completed?</label>
                <div class="segmented" role="radiogroup" [attr.aria-labelledby]="'st-' + d.date">
                    @for (o of statusOptions; track o.value) {
                        <button type="button" role="radio" [attr.aria-checked]="form().status === o.value" [class.on]="form().status === o.value" [class]="o.cls" (click)="setStatus(o.value)">
                            {{ o.label }}
                        </button>
                    }
                </div>
            </div>

            @if (d.mcqTarget > 0) {
                <div class="fields mt">
                    <div class="field">
                        <label for="mcq-{{ d.date }}">MCQs attempted</label>
                        <app-stepper [inputId]="'mcq-' + d.date" label="MCQs attempted" [step]="10" [max]="2000" [value]="form().mcqAttempted" (changed)="set('mcqAttempted', $event)" />
                        <span class="hint">Target {{ d.mcqTarget }}</span>
                    </div>
                    <div class="field">
                        <label for="cor-{{ d.date }}">Correct</label>
                        <app-stepper [inputId]="'cor-' + d.date" label="Correct MCQs" [step]="5" [max]="form().mcqAttempted ?? 2000" [value]="form().mcqCorrect" (changed)="set('mcqCorrect', $event)" />
                        <span class="hint">Accuracy {{ accuracy() }}</span>
                    </div>
                    <div class="field">
                        <label for="pyq-{{ d.date }}">PYQs done</label>
                        <app-stepper [inputId]="'pyq-' + d.date" label="PYQs done" [step]="5" [max]="1000" [value]="form().pyqDone" (changed)="set('pyqDone', $event)" />
                        <span class="hint">Target {{ d.pyqTarget }}</span>
                    </div>
                    <div class="field">
                        <label for="img-{{ d.date }}">Image Qs done</label>
                        <app-stepper [inputId]="'img-' + d.date" label="Image Qs done" [step]="5" [max]="1000" [value]="form().imageDone" (changed)="set('imageDone', $event)" />
                        <span class="hint">Target {{ d.imageTarget }}</span>
                    </div>
                </div>
            } @else if (d.gt) {
                <p class="muted mt" style="margin-bottom:0">MCQ counts for a grand test go on its own page. <a [routerLink]="['/tests', d.gt]" style="color:var(--accent);font-weight:600">Open {{ d.gt }}</a></p>
            }

            <div class="fields mt">
                <div class="field">
                    <label for="hrs-{{ d.date }}">Effective study hours</label>
                    <app-stepper [inputId]="'hrs-' + d.date" label="Effective study hours" [step]="0.5" [max]="24" [decimal]="true" [value]="form().hours" (changed)="set('hours', $event)" />
                    <span class="hint">Planned {{ d.plannedHours }} h</span>
                </div>
                <div class="field">
                    <label>Day completion</label>
                    <div style="display:flex;align-items:center;gap:10px;min-height:42px">
                        <div class="bar-track" style="flex:1"><i [style.width.%]="completionPct() * 100"></i></div>
                        <b class="tnum">{{ pctText() }}</b>
                    </div>
                    <span class="hint">From MCQs and hours, 100% when marked done</span>
                </div>
            </div>

            <div class="field mt">
                <label for="tc-{{ d.date }}">Topics completed</label>
                <textarea pTextarea id="tc-{{ d.date }}" rows="2" [ngModel]="form().topicsCompleted" (ngModelChange)="setText('topicsCompleted', $event)" [placeholder]="d.topicsShort ?? ''" [autoResize]="true"></textarea>
            </div>
            <div class="field mt">
                <label for="rm-{{ d.date }}">Remarks</label>
                <textarea pTextarea id="rm-{{ d.date }}" rows="2" [ngModel]="form().remarks" (ngModelChange)="setText('remarks', $event)" placeholder="What to carry to the buffer day" [autoResize]="true"></textarea>
            </div>
        </div>
    `
})
export class DayLog {
    store = inject(Store);
    day = input.required<PlanDay>();
    title = input('Tonight’s log');

    form = signal<Form>(this.empty());
    saveState = signal<'idle' | 'saving' | 'saved'>('idle');
    private timer: ReturnType<typeof setTimeout> | null = null;
    private dirty: Partial<Form> = {};
    private dirtyDate: string | null = null;

    statusOptions: { value: DayStatus; label: string; cls: string }[] = [
        { value: 'Yes', label: 'Done', cls: 'yes' },
        { value: 'Partial', label: 'Partly', cls: 'partial' },
        { value: 'No', label: 'Not done', cls: 'no' }
    ];

    constructor() {
        // Load the stored values whenever another day is shown.
        effect(() => {
            const date = this.day().date;
            untracked(() => {
                this.flushNow();
                const p = this.store.data().progress[date];
                this.form.set(p ? { ...this.empty(), ...p } : this.empty());
                this.saveState.set('idle');
            });
        });
    }

    accuracy = computed(() => {
        const f = this.form();
        return f.mcqAttempted ? pct((f.mcqCorrect ?? 0) / f.mcqAttempted) : '–';
    });

    completionPct = computed(() => {
        const f = this.form();
        return completion(this.day(), { ...f, date: this.day().date, blocksDone: [] });
    });
    pctText = computed(() => pct(this.completionPct()));

    setStatus(v: DayStatus) {
        const next = this.form().status === v ? null : v;
        this.set('status', next, 0);
    }

    setText(key: 'topicsCompleted' | 'remarks', v: string) {
        this.set(key, v, 800);
    }

    set<K extends keyof Form>(key: K, value: Form[K], delay = 400) {
        this.form.update((f) => ({ ...f, [key]: value }));
        if (key === 'mcqAttempted' && value != null && (this.form().mcqCorrect ?? 0) > (value as number)) {
            this.form.update((f) => ({ ...f, mcqCorrect: value as number }));
            this.dirty.mcqCorrect = value as number;
        }
        this.dirty[key] = value;
        this.dirtyDate = this.day().date;
        this.saveState.set('saving');
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flushNow(), delay);
    }

    private flushNow() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        const patch = this.dirty;
        this.dirty = {};
        if (Object.keys(patch).length && this.dirtyDate) {
            this.store.saveProgress(this.dirtyDate, patch);
            this.saveState.set('saved');
        }
    }

    private empty(): Form {
        return { mcqAttempted: null, mcqCorrect: null, pyqDone: null, imageDone: null, hours: null, topicsCompleted: null, remarks: null, status: null };
    }
}
