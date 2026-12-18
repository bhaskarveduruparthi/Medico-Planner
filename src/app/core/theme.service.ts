import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'system' | 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
    readonly mode = signal<ThemeMode>((localStorage.getItem('pg.theme') as ThemeMode) || 'system');
    private mq = window.matchMedia('(prefers-color-scheme: dark)');

    init() {
        this.apply();
        this.mq.addEventListener('change', () => this.apply());
    }

    set(mode: ThemeMode) {
        this.mode.set(mode);
        localStorage.setItem('pg.theme', mode);
        this.apply();
    }

    private apply() {
        const m = this.mode();
        const dark = m === 'dark' || (m === 'system' && this.mq.matches);
        document.documentElement.classList.toggle('app-dark', dark);
        document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.setAttribute('content', dark ? '#0c1020' : '#f3f5f9'));
    }
}
