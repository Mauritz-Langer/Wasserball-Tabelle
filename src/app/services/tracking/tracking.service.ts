import { Injectable, InjectionToken, effect, inject } from '@angular/core';
import type { PostHog } from 'posthog-js';
import { ConsentService } from '../consent/consent.service';

/** Public project key of the PostHog project "Wasserball Live" (EU). Safe to ship in client code. */
const POSTHOG_KEY = 'phc_mYpm5Jp7qQucwSxiap3d59PWToajof4PFM6BUnhESD2d';
const POSTHOG_HOST = 'https://eu.i.posthog.com';

/** Loads the PostHog SDK on demand (replaceable in tests). */
export const POSTHOG_LOADER = new InjectionToken<() => Promise<PostHog>>('POSTHOG_LOADER', {
    providedIn: 'root',
    factory: () => () => import('posthog-js').then(m => m.default)
});

/**
 * Central wrapper around PostHog. All tracking goes through here so it is
 * gated on the user's consent (GDPR): nothing is sent unless the user has
 * explicitly opted in.
 *
 * The service follows the consent signal itself, so granting or revoking it
 * anywhere (banner or privacy page) takes effect at once. The SDK is loaded on
 * demand — visitors who decline (or have not decided yet) never download it.
 */
@Injectable({ providedIn: 'root' })
export class TrackingService {
    private consent = inject(ConsentService);
    private load = inject(POSTHOG_LOADER);
    private sdk: Promise<PostHog | null> | null = null;

    constructor() {
        effect(() => {
            if (this.consent.decision() === 'granted') this.enable();
            else if (this.sdk) this.sdk.then(ph => ph?.opt_out_capturing());
        });
    }

    private enable(): void {
        if (this.sdk) {
            this.sdk.then(ph => ph?.opt_in_capturing());
            return;
        }
        this.sdk = this.load()
            .then(posthog => {
                posthog.init(POSTHOG_KEY, {
                    api_host: POSTHOG_HOST,
                    // Angular routes on the client: count a pageview per route change.
                    capture_pageview: 'history_change',
                    capture_pageleave: true,
                    // Anonymous visitors only: no person profiles are created.
                    person_profiles: 'identified_only',
                    disable_session_recording: true
                });
                return posthog;
            })
            .catch(e => {
                console.warn('Analytics konnte nicht geladen werden:', e);
                this.sdk = null;
                return null;
            });
    }

    /** Track an event — no-op unless the user consented. */
    track(event: string, props?: Record<string, unknown>): void {
        if (!this.consent.hasConsent || !this.sdk) return;
        this.sdk.then(ph => ph?.capture(event, props));
    }
}
