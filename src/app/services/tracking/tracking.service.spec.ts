import { TestBed } from '@angular/core/testing';
import { ConsentService } from '../consent/consent.service';
import { POSTHOG_LOADER, TrackingService } from './tracking.service';

const posthog = {
    init: vi.fn(),
    capture: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn()
};

/** Let the effect run and the lazy SDK import resolve. */
async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
}

describe('TrackingService', () => {
    let consent: ConsentService;
    let tracking: TrackingService;

    beforeEach(() => {
        localStorage.removeItem('analytics-consent');
        vi.clearAllMocks();
        TestBed.configureTestingModule({
            providers: [{ provide: POSTHOG_LOADER, useValue: () => Promise.resolve(posthog) }]
        });
        consent = TestBed.inject(ConsentService);
        tracking = TestBed.inject(TrackingService);
    });

    afterEach(() => localStorage.removeItem('analytics-consent'));

    it('loads nothing and sends nothing without consent', async () => {
        tracking.track('League Selected');
        await settle();
        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
    });

    it('starts PostHog on consent and sends events', async () => {
        consent.accept();
        await settle();
        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(posthog.init.mock.calls[0][1]).toMatchObject({ api_host: 'https://eu.i.posthog.com' });

        tracking.track('League Selected', { leagueName: '1. Liga' });
        await settle();
        expect(posthog.capture).toHaveBeenCalledWith('League Selected', { leagueName: '1. Liga' });
    });

    it('stops capturing when consent is revoked and resumes when granted again', async () => {
        consent.accept();
        await settle();
        consent.decline();
        await settle();
        expect(posthog.opt_out_capturing).toHaveBeenCalled();

        tracking.track('League Selected');
        await settle();
        expect(posthog.capture).not.toHaveBeenCalled();

        consent.accept();
        await settle();
        expect(posthog.opt_in_capturing).toHaveBeenCalled();
        expect(posthog.init).toHaveBeenCalledTimes(1);
    });
});
