import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Stats } from '../core/stats.service';
import { pct } from '../core/util';

/** iPhone-only hub for the sections that don't fit in the tab bar. */
@Component({
    selector: 'app-more',
    imports: [RouterLink],
    template: `
        <div class="page">
            <header class="page-head"><div><h1>More</h1></div></header>
            <div class="group">
                <a class="row" routerLink="/progress">
                    <i class="pi pi-chart-bar" style="font-size:18px;color:var(--r1)"></i>
                    <span class="grow"><span class="title">Progress</span><span class="sub" style="display:block">{{ pctFn(stats.subjectRevisionsDone() / 76) }} of the syllabus revised, {{ stats.backlog().length }} days behind</span></span>
                    <i class="pi pi-chevron-right chev"></i>
                </a>
                <a class="row" routerLink="/subjects">
                    <i class="pi pi-list-check" style="font-size:18px;color:var(--r2)"></i>
                    <span class="grow"><span class="title">Subjects</span><span class="sub" style="display:block">19 subjects across four revisions</span></span>
                    <i class="pi pi-chevron-right chev"></i>
                </a>
                <a class="row" routerLink="/guide">
                    <i class="pi pi-clock" style="font-size:18px;color:var(--r3)"></i>
                    <span class="grow"><span class="title">Routine</span><span class="sub" style="display:block">Time-slots for study, test and buffer days</span></span>
                    <i class="pi pi-chevron-right chev"></i>
                </a>
                <a class="row" routerLink="/settings">
                    <i class="pi pi-cog" style="font-size:18px;color:var(--ink-3)"></i>
                    <span class="grow"><span class="title">Settings</span><span class="sub" style="display:block">Appearance, marking, Excel export, backup</span></span>
                    <i class="pi pi-chevron-right chev"></i>
                </a>
            </div>
        </div>
    `
})
export class MorePage {
    stats = inject(Stats);
    pctFn = (v: number) => pct(v);
}
