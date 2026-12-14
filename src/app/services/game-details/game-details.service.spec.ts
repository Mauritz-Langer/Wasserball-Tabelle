import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { GameDetailsService } from './game-details.service';
import { ApiProxyService } from '../api-proxy/api-proxy.service';

describe('GameDetailsService', () => {
  let service: GameDetailsService;
  let httpMock: HttpTestingController;
  let apiProxyService: ApiProxyService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [GameDetailsService, ApiProxyService]
    });
    service = TestBed.inject(GameDetailsService);
    httpMock = TestBed.inject(HttpTestingController);
    apiProxyService = TestBed.inject(ApiProxyService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getGameData', () => {
    it('should fetch game data via HTTP', () => {
      const mockLink = 'Game.aspx?Season=2025&LeagueID=298&GameID=123';
      const mockHtml = '<html><body>Game Data</body></html>';

      service.getGameData(mockLink).subscribe(data => {
        expect(data).toBe(mockHtml);
      });

      const expectedUrl = apiProxyService.getApiUrl('/Modules/WB/' + mockLink);
      const req = httpMock.expectOne(expectedUrl);
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('text');
      req.flush(mockHtml);
    });
  });

  describe('parseHtmlToGameDetails', () => {
    it('should parse HTML without throwing', () => {
      const html = `
        <html><body>
          <span id="ContentSection__gameidLabel">12345</span>
          <span id="ContentSection__leagueLabel">Bundesliga</span>
        </body></html>
      `;

      expect(() => {
        const result = service.parseHtmlToGameDetails(html);
        expect(result).toBeDefined();
        expect(result.gameId).toBe('12345');
      }).not.toThrow();
    });

    it('should handle empty HTML', () => {
      const html = '<html><body></body></html>';

      expect(() => {
        const result = service.parseHtmlToGameDetails(html);
        expect(result).toBeDefined();
      }).not.toThrow();
    });

    it('should handle malformed HTML gracefully', () => {
      const html = '<html><body><invalid>';

      expect(() => {
        const result = service.parseHtmlToGameDetails(html);
        expect(result).toBeDefined();
      }).not.toThrow();
    });
  });

  describe('current DSV markup (ids renamed in Dec 2026)', () => {
    const html = `<html><body>
      <span id="HeaderSpan"><img src="LogoHandler.ashx?a=1" />Wfr. Spandau 04 : <img src="LogoHandler.ashx?a=2" />SV Cannstatt</span>
      <span id="LeagueSpan"> Wasserball Bundesliga Männer</span>
      <span id="ScoringSpan">3 Punktsystem</span>
      <span id="PlayKindSpan">Runde</span>
      <span id="GameIdSpan">101</span>
      <span id="StartDateSpan">10.10.2026 15:00 Uhr</span>
      <span id="EndGameSpan">10.10.2026 16:04 Uhr</span>
      <a href="https://www.youtube.com/live/x" id="VideoLink">Link</a>
      <span id="PoolNameSpan">Schwimmhalle Schöneberg</span>
      <span id="Schiedsrichter1Span">Fester, Gerrit</span>
      <div id="scoreboard" class="card"><div id="scoreboard_data"><table>
        <tr><th></th><th>Heim</th><th>Gast</th></tr>
        <tr><th>Tore Total</th><td><b>26</b></td><td><b>5</b></td></tr>
        <tr><th>Tore Abschn. 1-2-3-4</th><td>7-8-4-7</td><td>0-2-1-2</td></tr>
      </table></div></div>
      <span id="WhiteSpan">Wfr. Spandau 04</span>
      <span id="WhiteCoachSpan"><strong>Trainer:</strong> Restovic, Marin</span>
      <span id="BlueSpan">SV Cannstatt</span>
      <span id="BlueBetreuerSpan"><strong>Betreuer:</strong> </span>
      <span id="StatsHomeSpan">Wfr. Spandau 04</span>
      <div id="stats_home"><table><tr><th>Überzahl</th><td>7</td></tr></table></div>
      <table><tr>
        <td><span id="_gameRepeater_PeriodSpan_0">1</span></td>
        <td><span id="_gameRepeater_TimeResultSpan_0">7:49</span></td>
        <td><span id="_gameRepeater_HomeSpan_0">12</span></td>
        <td><span id="_gameRepeater_GuestSpan_0"></span></td>
        <td><span id="_gameRepeater_PlayerSpan_0">Culina, K.</span></td>
        <td><span id="_gameRepeater_EventKeySpan_0" title="Tor">T</span></td>
        <td><span id="_gameRepeater_GoalsSpan_0">1:0</span></td>
      </tr></table>
    </body></html>`;

    it('parses teams, score, officials, events and statistics', () => {
      const d = service.parseHtmlToGameDetails(html);
      expect(d.gameId).toBe('101');
      expect(d.league).toBe('Wasserball Bundesliga Männer');
      expect(d.startDate).toBe('10.10.2026 15:00 Uhr');
      expect(d.endGameTime).toBe('10.10.2026 16:04 Uhr');
      expect(d.homeTeam.name).toBe('Wfr. Spandau 04');
      expect(d.guestTeam.name).toBe('SV Cannstatt');
      expect(d.homeTeam.logoUrl).toContain('LogoHandler.ashx?a=1');
      expect(d.homeTeam.coach).toBe('Restovic, Marin');
      expect(d.guestTeam.assistant).toBeUndefined();
      expect(d.finalScore).toBe('26:5');
      expect(d.scoringSystem).toBe('3 Punktsystem');
      expect(d.quarterScores).toHaveLength(4);
      expect(d.venue.poolName).toBe('Schwimmhalle Schöneberg');
      expect(d.officials.referee1).toBe('Fester, Gerrit');
      expect(d.videoLink).toBe('https://www.youtube.com/live/x');
      expect(d.events).toEqual([expect.objectContaining({
        side: 'home', cap: '12', time: '7:49', period: 1, homeScore: 1, guestScore: 0,
        player: 'Culina, K.', eventType: 'T'
      })]);
      expect(d.statistics?.home.data).toEqual({ 'Überzahl': '7' });
    });
  });
});
