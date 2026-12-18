import { Component, computed, inject, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { Store } from '../core/store.service';
import { ThemeMode, ThemeService } from '../core/theme.service';
import { todayIso } from '../core/util';
import { Stepper } from '../shared/stepper';

@Component({
    selector: 'app-settings',
    imports: [ButtonModule, Stepper],
    template: `
        <div class="page" style="max-width:760px">
            <header class="page-head">
                <div>
                    <h1>Settings</h1>
                    <p>{{ syncText() }}</p>
                </div>
            </header>

            @if (!standalone()) {
                <div class="banner" style="background:color-mix(in srgb, var(--r1) 12%, var(--card))">
                    <i class="pi pi-mobile"></i>
                    <span>To install on the iPad or iPhone, open this page in Safari, tap the Share button, then <b>Add to Home Screen</b>.</span>
                </div>
            }

            <h3 class="group-title">Appearance</h3>
            <div class="group pad">
                <div class="segmented" role="radiogroup" aria-label="Appearance">
                    @for (m of modes; track m.v) {
                        <button type="button" role="radio" [class.on]="theme.mode() === m.v" [attr.aria-checked]="theme.mode() === m.v" (click)="theme.set(m.v)">{{ m.label }}</button>
                    }
                </div>
            </div>

            <h3 class="group-title" style="margin-top:22px">Grand test marking</h3>
            <div class="group pad">
                <div class="fields three">
                    <div class="field">
                        <label for="s-mc">Marks per correct</label>
                        <app-stepper inputId="s-mc" label="Marks per correct" [max]="10" [value]="s().marksCorrect" (changed)="save('marksCorrect', $event)" />
                    </div>
                    <div class="field">
                        <label for="s-mn">Minus per incorrect</label>
                        <app-stepper inputId="s-mn" label="Minus per incorrect" [max]="10" [decimal]="true" [step]="0.25" [value]="s().marksNegative" (changed)="save('marksNegative', $event)" />
                    </div>
                    <div class="field">
                        <label for="s-q">Questions per test</label>
                        <app-stepper inputId="s-q" label="Questions per test" [max]="1000" [step]="10" [value]="s().questionsPerGt" (changed)="save('questionsPerGt', $event)" />
                    </div>
                </div>
                <p class="muted" style="font-size:13px;margin:12px 0 0">NEET PG: +4 for a correct answer, −1 for a wrong one, 200 questions.</p>
            </div>

            <h3 class="group-title" style="margin-top:22px">Your data</h3>
            <div class="group">
                <button class="row" (click)="exportXlsx()" [disabled]="busy()">
                    <i class="pi pi-file-excel" style="color:var(--good);font-size:18px"></i>
                    <span class="grow"><span class="title">Export to Excel</span><span class="sub" style="display:block">The original planner workbook, filled in with everything logged here</span></span>
                    <i class="pi pi-download chev"></i>
                </button>
                <button class="row" (click)="backup()" [disabled]="busy()">
                    <i class="pi pi-save" style="font-size:18px"></i>
                    <span class="grow"><span class="title">Download a backup</span><span class="sub" style="display:block">A JSON file you can restore later</span></span>
                    <i class="pi pi-download chev"></i>
                </button>
                <label class="row" style="cursor:pointer">
                    <i class="pi pi-upload" style="font-size:18px"></i>
                    <span class="grow"><span class="title">Restore from a backup</span><span class="sub" style="display:block">Replaces everything on the server with the file</span></span>
                    <input type="file" accept="application/json,.json" (change)="restore($event)" style="display:none" />
                </label>
                <button class="row" (click)="store.sync()">
                    <i class="pi pi-sync" style="font-size:18px" [class.pi-spin]="store.loading()"></i>
                    <span class="grow"><span class="title">Sync now</span><span class="sub" style="display:block">{{ syncText() }}</span></span>
                </button>
            </div>

            @if (store.passcode) {
                <h3 class="group-title" style="margin-top:22px">Privacy</h3>
                <div class="group">
                    <button class="row" (click)="store.lock()">
                        <i class="pi pi-lock" style="font-size:18px"></i>
                        <span class="grow"><span class="title">Lock the planner</span><span class="sub" style="display:block">Asks for the passcode next time</span></span>
                    </button>
                </div>
            }

            <p class="muted" style="font-size:13px;margin:22px 4px">NEET PG 2027 revision planner, 16 January to 20 May 2027.</p>
        </div>
    `
})
export class SettingsPage {
    store = inject(Store);
    theme = inject(ThemeService);
    private toast = inject(MessageService);
    busy = signal(false);
    s = computed(() => this.store.data().settings);

    modes: { v: ThemeMode; label: string }[] = [
        { v: 'system', label: 'Automatic' },
        { v: 'light', label: 'Light' },
        { v: 'dark', label: 'Dark' }
    ];

    standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

    syncText = computed(() => {
        const n = this.store.pending();
        if (n) return `${n} change${n === 1 ? '' : 's'} waiting to sync`;
        if (!this.store.online()) return 'Offline. Changes stay on this device until it reconnects.';
        const t = this.store.lastSync();
        return t ? `All changes saved, synced at ${t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'All changes saved';
    });

    save(key: 'marksCorrect' | 'marksNegative' | 'questionsPerGt', v: number | null) {
        if (v == null || (key === 'questionsPerGt' && v < 1)) return;
        this.store.saveSettings({ [key]: v });
    }

    async exportXlsx() {
        await this.run(() => this.store.download('/api/export.xlsx', `NEET_PG_2027_Planner_${todayIso()}.xlsx`), 'Excel file downloaded');
    }

    async backup() {
        await this.run(() => this.store.download('/api/backup', `neetpg-backup-${todayIso()}.json`), 'Backup downloaded');
    }

    async restore(ev: Event) {
        const input = ev.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        if (!confirm('Replace all planner data with this backup?')) return;
        await this.run(() => this.store.restore(file), 'Backup restored');
    }

    private async run(fn: () => Promise<void>, done: string) {
        this.busy.set(true);
        try {
            await fn();
            this.toast.add({ severity: 'success', summary: done, life: 2500 });
        } catch {
            this.toast.add({ severity: 'error', summary: 'That needs a connection to the planner server', detail: 'Try again when you are online.', life: 4000 });
        } finally {
            this.busy.set(false);
        }
    }
}
