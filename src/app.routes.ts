import { Routes } from '@angular/router';
import { Shell } from './app/layout/shell';

export const appRoutes: Routes = [
    {
        path: '',
        component: Shell,
        children: [
            { path: '', loadComponent: () => import('./app/pages/today').then((m) => m.TodayPage), data: { tab: 'today' } },
            { path: 'day/:date', loadComponent: () => import('./app/pages/today').then((m) => m.TodayPage), data: { tab: 'today' } },
            { path: 'plan', loadComponent: () => import('./app/pages/calendar').then((m) => m.CalendarPage), data: { tab: 'plan' } },
            { path: 'plan/:date', loadComponent: () => import('./app/pages/calendar').then((m) => m.CalendarPage), data: { tab: 'plan' } },
            { path: 'tests', loadComponent: () => import('./app/pages/tests').then((m) => m.TestsPage), data: { tab: 'tests' } },
            { path: 'tests/:no', loadComponent: () => import('./app/pages/tests').then((m) => m.TestsPage), data: { tab: 'tests' } },
            { path: 'notebook', loadComponent: () => import('./app/pages/notebook').then((m) => m.NotebookPage), data: { tab: 'notebook' } },
            { path: 'notebook/:id', loadComponent: () => import('./app/pages/notebook').then((m) => m.NotebookPage), data: { tab: 'notebook' } },
            { path: 'progress', loadComponent: () => import('./app/pages/progress').then((m) => m.ProgressPage), data: { tab: 'more' } },
            { path: 'subjects', loadComponent: () => import('./app/pages/subjects').then((m) => m.SubjectsPage), data: { tab: 'more' } },
            { path: 'guide', loadComponent: () => import('./app/pages/guide').then((m) => m.GuidePage), data: { tab: 'more' } },
            { path: 'settings', loadComponent: () => import('./app/pages/settings').then((m) => m.SettingsPage), data: { tab: 'more' } },
            { path: 'more', loadComponent: () => import('./app/pages/more').then((m) => m.MorePage), data: { tab: 'more' } }
        ]
    },
    { path: '**', redirectTo: '' }
];
