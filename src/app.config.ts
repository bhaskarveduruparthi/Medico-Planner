import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, isDevMode, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { appRoutes } from './app.routes';

/** Aura, re-tinted to the planner's ink navy so PrimeNG controls match the rest of the app. */
const Ink = definePreset(Aura, {
    semantic: {
        primary: {
            50: '#eef1f8',
            100: '#d9dff0',
            200: '#b4bfdf',
            300: '#8a99c8',
            400: '#6676ad',
            500: '#48578f',
            600: '#344275',
            700: '#27325c',
            800: '#1f2848',
            900: '#1a2238',
            950: '#0f1424'
        },
        colorScheme: {
            light: { primary: { color: '{primary.900}', contrastColor: '#ffffff', hoverColor: '{primary.700}', activeColor: '{primary.600}' } },
            dark: { primary: { color: '{primary.100}', contrastColor: '{primary.950}', hoverColor: '{primary.200}', activeColor: '{primary.300}' } }
        }
    }
});

export const appConfig: ApplicationConfig = {
    providers: [
        provideRouter(appRoutes, withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
        provideHttpClient(withFetch()),
        provideZonelessChangeDetection(),
        providePrimeNG({ theme: { preset: Ink, options: { darkModeSelector: '.app-dark' } }, ripple: false }),
        MessageService,
        provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode(), registrationStrategy: 'registerWhenStable:30000' })
    ]
};
