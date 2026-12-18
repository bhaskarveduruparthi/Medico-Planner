import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { map } from 'rxjs';
import { ErrorEntry } from '../core/models';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { SUBJECT_ABBR, daysBetween, fmtDate, uuid } from '../core/util';

type Filter = 'open' | 'resolved' | 'all';

@Component({
    selector: 'app-notebook',
    imports: [RouterLink, FormsModule, InputTextModule, TextareaModule],
    template: `
        <div class="page kind-r4">
            <header class="page-head" [class.only-ipad]="!!selectedId()">
                <div>
                    <h1>Error notebook</h1>
                    <p>{{ stats.openErrors().length }} open, {{ highOpen() }} high priority</p>
                </div>
                <div class="actions">
                    <button class="icon-btn primary" (click)="create()" aria-label="New entry"><i class="pi pi-plus"></i></button>
                </div>
            </header>

            <div class="split" [class.has-detail]="!!selectedId()">
                <div class="list">
                    <div class="segmented" role="radiogroup" aria-label="Show">
                        @for (f of filters; track f.v) {
                            <button type="button" role="radio" [class.on]="filter() === f.v" [attr.aria-checked]="filter() === f.v" (click)="filter.set(f.v)">{{ f.label }}</button>
                        }
                    </div>
                    <div class="fields mt" style="gap:8px">
                        <input pInputText type="search" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Search topic or concept" aria-label="Search" />
                        <select class="native-select" [ngModel]="subject()" (ngModelChange)="subject.set($event)" aria-label="Subject">
                            <option value="">All subjects</option>
                            @for (s of subjects(); track s) {
                                <option [value]="s">{{ s }}</option>
                            }
                        </select>
                    </div>
                    <div class="group mt">
                        @for (e of list(); track e.id) {
                            <a class="row" [routerLink]="['/notebook', e.id]" [class.selected]="e.id === selectedId()" [replaceUrl]="isWide()">
                                <span class="grow">
                                    <span class="title ellipsis" style="display:block" [style.text-decoration]="e.resolved ? 'line-through' : null">{{ e.topic || 'Untitled entry' }}</span>
                                    <span class="sub ellipsis" style="display:block">{{ abbr(e.subject) }}{{ e.category ? ', ' + e.category : '' }}{{ e.dateIdentified ? ', ' + fmt(e.dateIdentified) : '' }}</span>
                                </span>
                                @if (e.priority) {
                                    <span class="chip" [class.bad]="e.priority === 'High'" [class.warn]="e.priority === 'Medium'" [class.quiet]="e.priority === 'Low'">{{ e.priority }}</span>
                                }
                                <i class="pi pi-chevron-right chev only-phone"></i>
                            </a>
                        } @empty {
                            <div class="empty">
                                <i class="pi pi-book"></i>
                                @if (store.data().errors.length) {
                                    Nothing matches these filters.
                                } @else {
                                    Log every wrong, guessed or slow question here. Tap + to add the first one.
                                }
                            </div>
                        }
                    </div>
                    @if (categories().length) {
                        <h3 class="group-title" style="margin-top:22px">Open mistakes by type</h3>
                        <div class="group">
                            @for (c of categories(); track c.name) {
                                <div class="row" style="cursor:default">
                                    <span class="grow">{{ c.name }}</span>
                                    <span class="value">{{ c.open }} of {{ c.total }}</span>
                                </div>
                            }
                        </div>
                    }
                </div>

                <div class="detail">
                    @if (selectedId()) {
                        <a routerLink="/notebook" class="back-link only-phone"><i class="pi pi-chevron-left" style="font-size:13px"></i> Notebook</a>
                        <div class="page-head" style="padding-top:4px">
                            <div>
                                <h1 style="font-size:26px">{{ isNew() ? 'New entry' : form().topic || 'Entry' }}</h1>
                                <p>{{ openFor() }}</p>
                            </div>
                            <div class="actions">
                                @if (!isNew()) {
                                    <button class="icon-btn" (click)="remove()" aria-label="Delete entry"><i class="pi pi-trash" style="color:var(--bad)"></i></button>
                                }
                            </div>
                        </div>

                        <div class="group pad">
                            <div class="fields">
                                <div class="field">
                                    <label for="en-d">Date identified</label>
                                    <input pInputText type="date" id="en-d" [ngModel]="form().dateIdentified" (ngModelChange)="set('dateIdentified', $event || null)" />
                                </div>
                                <div class="field">
                                    <label for="en-src">Source</label>
                                    <select class="native-select" id="en-src" [ngModel]="form().source ?? ''" (ngModelChange)="set('source', $event || null)">
                                        <option value="">Choose</option>
                                        @for (s of lists().source; track s) { <option [value]="s">{{ s }}</option> }
                                    </select>
                                </div>
                                <div class="field full">
                                    <label for="en-sub">Subject</label>
                                    <select class="native-select" id="en-sub" [ngModel]="form().subject ?? ''" (ngModelChange)="set('subject', $event || null)">
                                        <option value="">Choose</option>
                                        @for (s of lists().subjects; track s) { <option [value]="s">{{ s }}</option> }
                                    </select>
                                </div>
                                <div class="field full">
                                    <label for="en-t">Topic</label>
                                    <input pInputText id="en-t" [ngModel]="form().topic" (ngModelChange)="set('topic', $event, 700)" placeholder="e.g. Vaccine storage" />
                                </div>
                                <div class="field">
                                    <label for="en-cat">Mistake type</label>
                                    <select class="native-select" id="en-cat" [ngModel]="form().category ?? ''" (ngModelChange)="set('category', $event || null)">
                                        <option value="">Choose</option>
                                        @for (s of lists().mistakeCategories; track s) { <option [value]="s">{{ s }}</option> }
                                    </select>
                                </div>
                                <div class="field">
                                    <label for="en-q">Question reference</label>
                                    <input pInputText id="en-q" [ngModel]="form().questionRef" (ngModelChange)="set('questionRef', $event, 700)" placeholder="e.g. GT-01 Q87" />
                                </div>
                                <div class="field full">
                                    <label for="en-c">Correct concept</label>
                                    <textarea pTextarea id="en-c" rows="3" [autoResize]="true" [ngModel]="form().correctConcept" (ngModelChange)="set('correctConcept', $event, 700)" placeholder="The fact or rule to remember"></textarea>
                                </div>
                                <div class="field full">
                                    <label for="en-r">Why it went wrong</label>
                                    <textarea pTextarea id="en-r" rows="2" [autoResize]="true" [ngModel]="form().reason" (ngModelChange)="set('reason', $event, 700)" placeholder="e.g. Confused with BCG"></textarea>
                                </div>
                            </div>
                        </div>

                        <h3 class="group-title" style="margin-top:22px">
                            <span>Follow-up</span>
                            <span class="save-state">{{ saved() ? (store.pending() ? 'Saved on this device' : 'Saved') : '' }}</span>
                        </h3>
                        <div class="group pad">
                            <div class="field">
                                <label id="en-p">Revision priority</label>
                                <div class="segmented" role="radiogroup" aria-labelledby="en-p">
                                    @for (p of lists().priority; track p) {
                                        <button type="button" role="radio" [class.on]="form().priority === p" [attr.aria-checked]="form().priority === p" [class.no]="p === 'High'" [class.partial]="p === 'Medium'" (click)="set('priority', form().priority === p ? null : p, 0)">{{ p }}</button>
                                    }
                                </div>
                            </div>
                            <div class="fields mt">
                                <div class="field">
                                    <label for="en-rv">Revisited on</label>
                                    <input pInputText type="date" id="en-rv" [ngModel]="form().revisitedOn" (ngModelChange)="set('revisitedOn', $event || null)" />
                                </div>
                                <div class="field">
                                    <label id="en-res">Resolved?</label>
                                    <div class="segmented" role="radiogroup" aria-labelledby="en-res">
                                        <button type="button" role="radio" class="yes" [class.on]="form().resolved" [attr.aria-checked]="form().resolved" (click)="resolve(true)">Yes</button>
                                        <button type="button" role="radio" [class.on]="!form().resolved" [attr.aria-checked]="!form().resolved" (click)="resolve(false)">No</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        @if (isNew()) {
                            <p class="muted" style="font-size:13px;margin:12px 4px">The entry is saved as soon as you fill in a field.</p>
                        }
                    } @else {
                        <div class="group only-ipad">
                            <div class="empty"><i class="pi pi-pencil"></i>Pick an entry to edit it, or tap + to log a new mistake.</div>
                        </div>
                    }
                </div>
            </div>
        </div>
    `
})
export class NotebookPage {
    store = inject(Store);
    stats = inject(Stats);
    private route = inject(ActivatedRoute);
    private router = inject(Router);

    filters: { v: Filter; label: string }[] = [
        { v: 'open', label: 'Open' },
        { v: 'resolved', label: 'Resolved' },
        { v: 'all', label: 'All' }
    ];
    filter = signal<Filter>('open');
    query = signal('');
    subject = signal('');

    selectedId = toSignal(this.route.paramMap.pipe(map((p) => p.get('id'))), { initialValue: null });
    lists = computed(() => this.store.plan()!.lists);
    subjects = computed(() => this.lists().subjects);
    existing = computed(() => this.store.data().errors.find((e) => e.id === this.selectedId()) ?? null);
    isNew = computed(() => !!this.selectedId() && !this.existing());

    form = signal<ErrorEntry>(this.blank(''));
    saved = signal(false);
    private timer: ReturnType<typeof setTimeout> | null = null;
    private pendingFor: string | null = null;

    constructor() {
        effect(() => {
            const id = this.selectedId();
            untracked(() => {
                this.flush();
                const e = this.store.data().errors.find((x) => x.id === id);
                this.form.set(e ? { ...e } : this.blank(id ?? ''));
                this.saved.set(false);
            });
        });
    }

    list = computed(() => {
        const q = this.query().trim().toLowerCase();
        const f = this.filter();
        const s = this.subject();
        const rank: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
        return this.store
            .data()
            .errors.filter((e) => (f === 'all' ? true : f === 'open' ? !e.resolved : e.resolved))
            .filter((e) => !s || e.subject === s)
            .filter((e) => !q || [e.topic, e.correctConcept, e.reason, e.questionRef].some((x) => x?.toLowerCase().includes(q)))
            .sort((a, b) => (f === 'open' ? (rank[a.priority ?? ''] ?? 3) - (rank[b.priority ?? ''] ?? 3) : 0) || (b.dateIdentified ?? '').localeCompare(a.dateIdentified ?? ''));
    });

    highOpen = computed(() => this.stats.openErrors().filter((e) => e.priority === 'High').length);

    categories = computed(() =>
        this.lists()
            .mistakeCategories.map((name) => {
                const all = this.store.data().errors.filter((e) => e.category === name);
                return { name, total: all.length, open: all.filter((e) => !e.resolved).length };
            })
            .filter((c) => c.total > 0)
    );

    openFor = computed(() => {
        const f = this.form();
        if (!f.dateIdentified) return 'Not saved yet';
        const end = f.resolved && f.revisitedOn ? f.revisitedOn : this.store.today();
        const n = Math.max(0, daysBetween(f.dateIdentified, end));
        return f.resolved ? `Resolved after ${n} day${n === 1 ? '' : 's'}` : `Open for ${n} day${n === 1 ? '' : 's'}`;
    });

    fmt = (iso: string) => fmtDate(iso);
    abbr = (s: string | null) => (s ? SUBJECT_ABBR[s] ?? s : 'No subject');
    isWide = () => window.matchMedia('(min-width: 768px)').matches;

    create() {
        this.router.navigate(['/notebook', uuid()], { replaceUrl: this.isWide() && !!this.selectedId() });
    }

    set<K extends keyof ErrorEntry>(key: K, value: ErrorEntry[K], delay = 0) {
        this.form.update((f) => ({ ...f, [key]: value }));
        this.pendingFor = this.form().id;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush(), delay);
    }

    resolve(v: boolean) {
        this.set('resolved', v);
        if (v && !this.form().revisitedOn) this.set('revisitedOn', this.store.today());
    }

    private flush() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        if (this.pendingFor && this.pendingFor === this.form().id) {
            this.store.saveError({ ...this.form() });
            this.saved.set(true);
        }
        this.pendingFor = null;
    }

    remove() {
        if (!confirm('Delete this entry? This can’t be undone.')) return;
        const id = this.form().id;
        this.pendingFor = null;
        this.store.deleteError(id);
        this.router.navigate(['/notebook'], { replaceUrl: true });
    }

    private blank(id: string): ErrorEntry {
        return {
            id,
            dateIdentified: this.store.today(),
            source: null,
            subject: null,
            topic: null,
            category: null,
            questionRef: null,
            correctConcept: null,
            reason: null,
            priority: null,
            revisitedOn: null,
            resolved: false
        };
    }
}
