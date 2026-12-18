import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { ToastModule } from 'primeng/toast';
import { Store } from './app/core/store.service';
import { ThemeService } from './app/core/theme.service';

@Component({
    selector: 'app-root',
    imports: [RouterOutlet, FormsModule, ButtonModule, InputTextModule, ToastModule],
    template: `
        <p-toast position="top-center" />
        @if (store.locked()) {
            <main class="center-screen">
                <form class="lock-card" (ngSubmit)="unlock()">
                    <img src="icons/icon-192.png" width="72" height="72" alt="" style="border-radius:18px" />
                    <h1>NEET PG Planner</h1>
                    <p>Enter the passcode to open your planner.</p>
                    <input pInputText type="password" name="code" [(ngModel)]="code" autocomplete="current-password" inputmode="numeric" placeholder="Passcode" style="text-align:center" />
                    @if (wrong()) {
                        <p style="color:var(--bad);margin:10px 0 0">That passcode didn’t match. Try again.</p>
                    }
                    <p-button type="submit" label="Open planner" styleClass="w-full" [loading]="busy()" [style]="{ 'margin-top': '14px', width: '100%' }" />
                </form>
            </main>
        } @else if (!store.ready()) {
            <main class="center-screen">
                @if (store.loadError(); as err) {
                    <div class="lock-card">
                        <h1>Can’t open the planner</h1>
                        <p>{{ err }}</p>
                        <p-button label="Try again" (onClick)="store.sync()" />
                    </div>
                } @else {
                    <p class="muted">Loading your plan…</p>
                }
            </main>
        } @else {
            <router-outlet />
        }
    `
})
export class AppComponent implements OnInit {
    store = inject(Store);
    private theme = inject(ThemeService);
    private sw = inject(SwUpdate);
    code = '';
    wrong = signal(false);
    busy = signal(false);

    ngOnInit() {
        this.theme.init();
        this.store.sync();
        if (this.sw.isEnabled) {
            // A new build is activated on the next launch; reload straight away if the app is idle at the start.
            this.sw.versionUpdates.subscribe((e) => {
                if (e.type === 'VERSION_READY' && this.store.pending() === 0) document.location.reload();
            });
        }
    }

    async unlock() {
        this.busy.set(true);
        const ok = await this.store.unlock(this.code);
        this.busy.set(false);
        this.wrong.set(!ok);
        if (ok) this.code = '';
    }
}
