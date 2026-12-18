import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Stats } from '../core/stats.service';
import { Store } from '../core/store.service';
import { dayKind } from '../core/util';

interface NavItem {
    path: string;
    label: string;
    icon: string;
    tab: string;
    exact?: boolean;
    badge?: () => number;
}

/**
 * iPhone: content + bottom tab bar (5 tabs, the rest live under More).
 * iPad portrait: icon rail on the left. iPad landscape: full sidebar with every section.
 */
@Component({
    selector: 'app-shell',
    imports: [RouterOutlet, RouterLink],
    template: `
        <div class="shell" [class]="'kind-' + kind()">
            <nav class="rail" aria-label="Sections">
                <div class="rail-brand">
                    <strong>NEET PG 2027</strong>
                    <span>Revision planner</span>
                </div>
                @for (item of railItems; track item.path) {
                    <a class="nav-link" [routerLink]="item.path" [class.active]="isActive(item)">
                        <i [class]="'pi ' + item.icon"></i>
                        <span>{{ item.label }}</span>
                        @if (item.badge && item.badge() > 0) {
                            <span class="nav-badge">{{ item.badge() }}</span>
                        }
                    </a>
                }
                <div class="rail-foot">
                    @if (store.pending() > 0) {
                        <span>{{ store.pending() }} change{{ store.pending() === 1 ? '' : 's' }} waiting to sync</span>
                    } @else if (!store.online()) {
                        <span>Offline – changes are kept on this iPad</span>
                    } @else {
                        <span>All changes saved</span>
                    }
                </div>
            </nav>

            <main class="main">
                @if (store.loadError(); as err) {
                    <div class="banner bad" role="alert">
                        <i class="pi pi-exclamation-circle"></i>
                        <span style="flex:1">{{ err }}</span>
                        <button class="icon-btn" (click)="store.loadError.set(null)" aria-label="Dismiss"><i class="pi pi-times"></i></button>
                    </div>
                }
                <router-outlet />
            </main>

            <nav class="tabbar" aria-label="Sections">
                @for (item of tabItems; track item.path) {
                    <a class="tab" [routerLink]="item.path" [class.active]="isActive(item)">
                        <i [class]="'pi ' + item.icon"></i>
                        <span>{{ item.label }}</span>
                        @if (item.badge && item.badge() > 0) {
                            <span class="nav-badge">{{ item.badge() }}</span>
                        }
                    </a>
                }
            </nav>
        </div>
    `
})
export class Shell {
    store = inject(Store);
    stats = inject(Stats);
    private router = inject(Router);
    private route = inject(ActivatedRoute);

    private tab = toSignal(
        this.router.events.pipe(
            filter((e) => e instanceof NavigationEnd),
            map(() => this.currentTab())
        ),
        { initialValue: this.currentTab() }
    );

    private url = toSignal(
        this.router.events.pipe(
            filter((e) => e instanceof NavigationEnd),
            map(() => this.router.url)
        ),
        { initialValue: this.router.url }
    );

    /** Tint the whole app with the colour of the revision cycle she is in today. */
    kind = computed(() => {
        const d = this.stats.focusDay();
        return d ? dayKind(d) : 'r1';
    });

    private pendingGt = () => this.stats.gtSummary().pendingAnalysis;
    private openErrors = () => this.stats.openErrors().length;

    tabItems: NavItem[] = [
        { path: '/', label: 'Today', icon: 'pi-sun', tab: 'today', exact: true },
        { path: '/plan', label: 'Plan', icon: 'pi-calendar', tab: 'plan' },
        { path: '/tests', label: 'Tests', icon: 'pi-stopwatch', tab: 'tests', badge: this.pendingGt },
        { path: '/notebook', label: 'Notebook', icon: 'pi-book', tab: 'notebook' },
        { path: '/more', label: 'More', icon: 'pi-ellipsis-h', tab: 'more' }
    ];

    railItems: NavItem[] = [
        { path: '/', label: 'Today', icon: 'pi-sun', tab: 'today', exact: true },
        { path: '/plan', label: 'Plan', icon: 'pi-calendar', tab: 'plan' },
        { path: '/tests', label: 'Grand tests', icon: 'pi-stopwatch', tab: 'tests', badge: this.pendingGt },
        { path: '/notebook', label: 'Notebook', icon: 'pi-book', tab: 'notebook' },
        { path: '/progress', label: 'Progress', icon: 'pi-chart-bar', tab: 'progress' },
        { path: '/subjects', label: 'Subjects', icon: 'pi-list-check', tab: 'subjects' },
        { path: '/guide', label: 'Routine', icon: 'pi-clock', tab: 'guide' },
        { path: '/settings', label: 'Settings', icon: 'pi-cog', tab: 'settings' }
    ];

    isActive(item: NavItem): boolean {
        const url = this.url().split('?')[0];
        if (item.path === '/') return url === '/' || url.startsWith('/day/');
        if (item.tab === 'more') return this.tab() === 'more';
        return url === item.path || url.startsWith(item.path + '/');
    }

    private currentTab(): string {
        let r = this.route.snapshot;
        while (r.firstChild) r = r.firstChild;
        return (r.data['tab'] as string) ?? 'today';
    }
}
