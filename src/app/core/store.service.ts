import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DayProgress, GtResult, Plan, Settings, SubjectState, SubjectStatus, UserData } from './models';
import { Routine, defaultRoutine } from './routine';
import { todayIso } from './util';

interface OutboxItem {
    method: 'PUT' | 'DELETE';
    url: string;
    body?: Record<string, unknown>;
}

const K = { plan: 'pg.plan', data: 'pg.data', outbox: 'pg.outbox', pass: 'pg.passcode' };

const EMPTY: UserData = {
    progress: {},
    gts: {},
    subjects: [],
    errors: [],
    settings: { marksCorrect: 4, marksNegative: 1, questionsPerGt: 200 },
    routine: null
};

function read<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

function write(key: string, value: unknown) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* storage full or unavailable – the server still has the data */
    }
}

/**
 * Single source of state for the app. Every edit is applied locally first, saved to
 * localStorage, and queued as an idempotent PUT/DELETE. The queue is sent whenever the
 * network is there, so she can keep logging on the iPad with no connection.
 */
@Injectable({ providedIn: 'root' })
export class Store {
    private http = inject(HttpClient);

    readonly plan = signal<Plan | null>(read<Plan | null>(K.plan, null));
    readonly data = signal<UserData>(read<UserData>(K.data, EMPTY));
    readonly outbox = signal<OutboxItem[]>(read<OutboxItem[]>(K.outbox, []));
    readonly locked = signal(false);
    readonly loading = signal(false);
    readonly loadError = signal<string | null>(null);
    readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
    readonly lastSync = signal<Date | null>(null);
    readonly today = signal(todayIso());

    readonly pending = computed(() => this.outbox().length);
    readonly ready = computed(() => this.plan() !== null);

    /** Her routine if she has edited it, else the workbook's. */
    readonly routine = computed<Routine | null>(() => {
        const plan = this.plan();
        if (!plan) return null;
        const base = defaultRoutine(plan);
        const mine = this.data().routine;
        return mine ? { study: mine.study ?? base.study, test: mine.test ?? base.test, buffer: mine.buffer ?? base.buffer } : base;
    });
    readonly routineEdited = computed(() => !!this.data().routine);

    private flushing = false;

    constructor() {
        if (typeof window !== 'undefined') {
            window.addEventListener('online', () => {
                this.online.set(true);
                this.sync();
            });
            window.addEventListener('offline', () => this.online.set(false));
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    this.today.set(todayIso());
                    this.sync();
                }
            });
            setInterval(() => this.today.set(todayIso()), 60_000);
        }
    }

    get passcode(): string {
        return localStorage.getItem(K.pass) ?? '';
    }

    private headers() {
        return new HttpHeaders({ 'X-Passcode': this.passcode });
    }

    async unlock(code: string): Promise<boolean> {
        try {
            await firstValueFrom(this.http.post('/api/auth', { passcode: code }));
            localStorage.setItem(K.pass, code);
            this.locked.set(false);
            await this.sync();
            return true;
        } catch {
            return false;
        }
    }

    lock() {
        localStorage.removeItem(K.pass);
        this.locked.set(true);
    }

    /** Send queued edits, then pull fresh data (only when nothing is left unsent). */
    async sync(): Promise<void> {
        this.loading.set(true);
        try {
            if (!this.plan()) {
                const plan = await firstValueFrom(this.http.get<Plan>('/api/plan', { headers: this.headers() }));
                this.plan.set(plan);
                write(K.plan, plan);
            }
            await this.flush();
            if (this.outbox().length === 0 && !this.locked()) {
                const data = await firstValueFrom(this.http.get<UserData>('/api/data', { headers: this.headers() }));
                this.setData(data);
                this.lastSync.set(new Date());
            }
            this.loadError.set(null);
            this.online.set(true);
        } catch (e) {
            this.handleError(e);
        } finally {
            this.loading.set(false);
        }
    }

    private handleError(e: unknown) {
        if (e instanceof HttpErrorResponse) {
            if (e.status === 401) {
                this.locked.set(true);
                return;
            }
            if (e.status === 0 || e.status === 504) {
                this.online.set(false);
                if (!this.plan()) this.loadError.set('Can’t reach the planner server. Check the connection and open the app again.');
                return;
            }
            this.loadError.set(e.error?.error ?? e.message);
        }
    }

    private async flush() {
        if (this.flushing) return;
        this.flushing = true;
        try {
            while (this.outbox().length) {
                const item = this.outbox()[0];
                try {
                    const res =
                        item.method === 'PUT'
                            ? await firstValueFrom(this.http.put<unknown>(item.url, item.body, { headers: this.headers() }))
                            : await firstValueFrom(this.http.delete<unknown>(item.url, { headers: this.headers() }));
                    this.shift();
                    this.applyServer(item, res);
                } catch (e) {
                    if (e instanceof HttpErrorResponse && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408) {
                        // The server rejected this edit (bad value). Drop it so it doesn't block the rest.
                        this.shift();
                        this.loadError.set(`Not saved: ${e.error?.error ?? 'invalid value'}`);
                        continue;
                    }
                    throw e;
                }
            }
        } finally {
            this.flushing = false;
        }
    }

    private shift() {
        const rest = this.outbox().slice(1);
        this.outbox.set(rest);
        write(K.outbox, rest);
    }

    private applyServer(item: OutboxItem, res: unknown) {
        if (item.method !== 'PUT' || this.outbox().some((o) => o.url === item.url)) return;
        const d = structuredClone(this.data());
        if (item.url.startsWith('/api/progress/')) {
            const p = res as DayProgress;
            d.progress[p.date] = p;
        } else if (item.url.startsWith('/api/gts/')) {
            const g = res as GtResult;
            d.gts[g.no] = g;
        } else if (item.url.startsWith('/api/settings')) {
            d.settings = res as Settings;
        } else return;
        this.setData(d);
    }

    private setData(d: UserData) {
        this.data.set(d);
        write(K.data, d);
    }

    private queue(item: OutboxItem) {
        let box = [...this.outbox()];
        if (item.method === 'DELETE') {
            box = box.filter((o) => o.url !== item.url);
            box.push(item);
        } else {
            // Never merge into the request that is already on its way (index 0 while flushing) –
            // it is removed from the queue when it returns, and the merged fields would be lost.
            const i = box.findIndex((o, idx) => o.method === 'PUT' && o.url === item.url && !(this.flushing && idx === 0));
            if (i >= 0) box[i] = { ...box[i], body: { ...box[i].body, ...item.body } };
            else box.push(item);
        }
        this.outbox.set(box);
        write(K.outbox, box);
        this.flush()
            .then(() => this.lastSync.set(new Date()))
            .catch((e) => this.handleError(e));
    }

    // ---------- edits ----------
    saveProgress(date: string, patch: Partial<DayProgress>) {
        const d = structuredClone(this.data());
        const cur: DayProgress = d.progress[date] ?? {
            date,
            topicsCompleted: null,
            mcqAttempted: null,
            mcqCorrect: null,
            pyqDone: null,
            imageDone: null,
            hours: null,
            status: null,
            remarks: null,
            blocksDone: []
        };
        d.progress[date] = { ...cur, ...patch };
        this.setData(d);
        this.queue({ method: 'PUT', url: `/api/progress/${date}`, body: patch as Record<string, unknown> });
    }

    saveGt(no: string, patch: Partial<GtResult>) {
        const d = structuredClone(this.data());
        const cur = d.gts[no] ?? ({ no, analysisDone: false } as GtResult);
        d.gts[no] = { ...cur, ...patch };
        this.setData(d);
        this.queue({ method: 'PUT', url: `/api/gts/${no}`, body: patch as Record<string, unknown> });
    }

    subjectStatus(subject: string, rev: number): SubjectStatus {
        return this.data().subjects.find((s) => s.subject === subject && s.rev === rev) ?? { subject, rev, status: 'Not Started', completedOn: null };
    }

    saveSubject(subject: string, rev: number, status: SubjectState, completedOn: string | null) {
        const d = structuredClone(this.data());
        const rec: SubjectStatus = { subject, rev, status, completedOn: status === 'Completed' ? completedOn : null };
        d.subjects = [...d.subjects.filter((s) => !(s.subject === subject && s.rev === rev)), rec];
        this.setData(d);
        // One URL per subject/revision so repeated taps coalesce into one request.
        this.queue({ method: 'PUT', url: `/api/subject-status?k=${encodeURIComponent(subject)}-${rev}`, body: { ...rec } });
    }

    /** Save her whole routine; null goes back to the workbook's. */
    saveRoutine(routine: Routine | null) {
        const d = structuredClone(this.data());
        d.routine = routine;
        this.setData(d);
        this.queue({ method: 'PUT', url: '/api/routine', body: { routine } });
    }

    saveSettings(patch: Partial<Settings>) {
        const d = structuredClone(this.data());
        d.settings = { ...d.settings, ...patch };
        this.setData(d);
        this.queue({ method: 'PUT', url: '/api/settings', body: patch as Record<string, unknown> });
    }

    // ---------- files ----------
    async download(url: string, filename: string) {
        const blob = await firstValueFrom(this.http.get(url, { headers: this.headers(), responseType: 'blob' }));
        // On iPad/iPhone the share sheet ("Save to Files", AirDrop, Mail) works better than a download link.
        const file = new File([blob], filename, { type: blob.type });
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
        if (/iPad|iPhone|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document && nav.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file], title: filename });
                return;
            } catch (e) {
                if ((e as DOMException).name === 'AbortError') return;
            }
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }

    async restore(file: File) {
        const json = JSON.parse(await file.text());
        await this.flush();
        const data = await firstValueFrom(this.http.post<UserData>('/api/restore', json, { headers: this.headers() }));
        this.setData(data);
    }
}
