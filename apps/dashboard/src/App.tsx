import { useEffect, useRef, useState, type ComponentType } from 'react';
import type { AppMode, SystemStatus } from '@sbos/types';
import { Button, Clock, DemoBanner, ModeBadge, StatusDot, connectionLabel, connectionTone } from '@sbos/ui';
import { api, type Health } from './api';
import { useApi, type ApiState } from './useApi';
import { useOnline, useUpdateAvailable } from './updates';
import { useMicOpen } from './voice/activity';
import { hashParts } from './hashItem';
import { ShortcutHelp, useShortcuts } from './shortcuts';
import { CommandCenter } from './sections/CommandCenter';
import { SecondBrain } from './sections/SecondBrain';
import { ContentStudio } from './sections/ContentStudio';
import { MarketingStudio } from './sections/MarketingStudio';
import { YouTubeStudio } from './sections/YouTubeStudio';
import { SocialStudio } from './sections/SocialStudio';
import { VideoStudio } from './sections/VideoStudio';
import { CodeLab } from './sections/CodeLab';
import { TradingLab } from './sections/TradingLab';
import { Projects } from './sections/Projects';
import { Skills } from './sections/Skills';
import { Automations } from './sections/Automations';
import { Memory } from './sections/Memory';
import { Settings } from './sections/Settings';
import { ApprovalCenter } from './sections/ApprovalCenter';
import { CompanyOverview } from './company/CompanyOverview';
import { AgentsPage } from './company/AgentsPage';
import { TaskQueue } from './company/TaskQueue';
import { COSTS_CHANGED, Costs } from './company/Costs';
import { KILL_CHANGED } from './trading/safety';
import { Research } from './sections/Research';
import { ToolRegistry } from './company/ToolRegistry';

export interface SectionProps {
  health: Health | undefined;
  /** Current mode; undefined until the API answered. */
  mode: AppMode | undefined;
  status: ApiState<SystemStatus>;
  /** Go to a section; itemId opens that item where the section supports it (#/brain/<id>). */
  navigate: (id: SectionId, itemId?: string) => void;
  /** True when the API cannot be reached or the browser is offline. */
  offline?: boolean;
}

const SECTIONS = [
  { id: 'command', label: 'Command Center', glyph: '◎', group: 'company', Component: CommandCenter },
  { id: 'company', label: 'Overzicht', glyph: '▦', group: 'company', Component: CompanyOverview },
  { id: 'agents', label: 'Agents', glyph: '◉', group: 'company', Component: AgentsPage },
  { id: 'queue', label: 'Task Queue', glyph: '☰', group: 'company', Component: TaskQueue },
  { id: 'marketing', label: 'Marketing Studio', glyph: '◈', group: 'studios', Component: MarketingStudio },
  { id: 'content', label: 'Content Studio', glyph: '✎', group: 'studios', Component: ContentStudio },
  { id: 'video', label: 'Video Studio', glyph: '▷', group: 'studios', Component: VideoStudio },
  { id: 'youtube', label: 'YouTube Studio', glyph: '▶', group: 'studios', Component: YouTubeStudio },
  { id: 'social', label: 'Social Media Studio', glyph: '❖', group: 'studios', Component: SocialStudio },
  { id: 'trading', label: 'Trading Lab', glyph: '◬', group: 'labs', Component: TradingLab },
  { id: 'code', label: 'Code Lab', glyph: '⌥', group: 'labs', Component: CodeLab },
  { id: 'brain', label: 'Second Brain', glyph: '◇', group: 'knowledge', Component: SecondBrain },
  { id: 'memory', label: 'Memory en Files', glyph: '⛁', group: 'knowledge', Component: Memory },
  { id: 'research', label: 'Research', glyph: '⌕', group: 'knowledge', Component: Research },
  { id: 'projects', label: 'Projects', glyph: '▤', group: 'knowledge', Component: Projects },
  { id: 'skills', label: 'Skills', glyph: '✦', group: 'system', Component: Skills },
  { id: 'tools', label: 'Tools', glyph: '⚒', group: 'system', Component: ToolRegistry },
  { id: 'automations', label: 'Automations', glyph: '↻', group: 'system', Component: Automations },
  { id: 'approvals', label: 'Approval Center', glyph: '✓', group: 'system', Component: ApprovalCenter },
  { id: 'costs', label: 'Kosten', glyph: '¤', group: 'system', Component: Costs },
  { id: 'settings', label: 'Settings', glyph: '⚙', group: 'system', Component: Settings },
] as const satisfies readonly { id: string; label: string; glyph: string; group: string; Component: ComponentType<SectionProps> }[];

/** Sidebar groups, in order. */
const GROUPS = [
  { id: 'company', label: 'Company' },
  { id: 'studios', label: "Studio's" },
  { id: 'labs', label: 'Labs' },
  { id: 'knowledge', label: 'Kennis' },
  { id: 'system', label: 'Systeem' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

const RAIL_KEY = 'sbos.rail.expanded';
const readRail = () => {
  try {
    return localStorage.getItem(RAIL_KEY) === '1';
  } catch {
    return false;
  }
};

function readHash(): SectionId {
  const id = hashParts().path[0];
  return (SECTIONS.find((s) => s.id === id)?.id ?? 'command') as SectionId;
}

export function App() {
  const [current, setCurrent] = useState<SectionId>(readHash);
  // While the API cannot be reached (e.g. still starting after the Mac booted), check every 3 s instead of 15 s.
  const [apiDown, setApiDown] = useState(false);
  const health = useApi(() => api.health(), [], apiDown ? 3_000 : 15_000);
  // When the API comes back, reload the open section so it does not keep showing the earlier errors.
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const down = !!health.error;
    setApiDown((was) => {
      if (was && !down) setEpoch((n) => n + 1);
      return down;
    });
  }, [health.error, health.updatedAt]);
  const starting = !!health.error && !health.data;
  const mode = health.data?.mode;
  const status = useApi(() => api.status(), [mode], 60_000);
  const update = useUpdateAvailable();
  const online = useOnline();
  const pending = useApi(() => api.approvals('pending'), [current], 10_000);
  // Global pause and budget level, shown on every page.
  const usage = useApi(() => api.usage(), [mode], 15_000);
  const [pausing, setPausing] = useState(false);
  const paused = !!usage.data?.settings?.paused;
  const budgetLevel = Math.max(usage.data?.dailyLevel ?? 0, usage.data?.monthlyLevel ?? 0);
  const togglePause = async () => {
    setPausing(true);
    try {
      await api.setPaused(!paused);
    } finally {
      setPausing(false);
      usage.reload();
      window.dispatchEvent(new Event(COSTS_CHANGED));
    }
  };
  useEffect(() => {
    const on = () => usage.reload();
    window.addEventListener(COSTS_CHANGED, on);
    return () => window.removeEventListener(COSTS_CHANGED, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trading kill switch: one click stops every trading action; switching it off happens in Trading Lab, with confirmation.
  const guard = useApi(() => api.tradingGuard(), [mode], 30_000);
  const guardOk = !!guard.data?.kill && !!guard.data.policy;
  const killOn = guardOk && !!guard.data?.kill.on;
  const [killing, setKilling] = useState(false);
  const stopTrading = async () => {
    setKilling(true);
    try {
      await api.setKillSwitch({ on: true, reason: 'Via de statusbalk' });
    } finally {
      setKilling(false);
      guard.reload();
      window.dispatchEvent(new Event(KILL_CHANGED));
    }
  };
  useEffect(() => {
    const on = () => guard.reload();
    window.addEventListener(KILL_CHANGED, on);
    return () => window.removeEventListener(KILL_CHANGED, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sidebar: slim by default and expandable on a computer; a slide-out menu on a phone.
  const [railExpanded, setRailExpanded] = useState(readRail);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  // The status bar's height varies (it wraps on narrower screens); the sidebar and the brain size from it.
  useEffect(() => {
    const el = bar.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--bar-h', `${Math.round(el.getBoundingClientRect().height)}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const toggleRail = () =>
    setRailExpanded((v) => {
      try {
        localStorage.setItem(RAIL_KEY, v ? '0' : '1');
      } catch {
        /* private mode: just not remembered */
      }
      return !v;
    });
  const closeDrawer = (returnFocus = true) => {
    setDrawerOpen(false);
    if (returnFocus) menuButton.current?.focus();
  };
  useEffect(() => {
    if (!drawerOpen) return;
    rail.current?.querySelector<HTMLElement>('a[aria-current="page"], a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [drawerOpen]);

  useEffect(() => {
    const onHash = () => {
      setCurrent(readHash());
      setDrawerOpen(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (id: SectionId, itemId?: string) => {
    window.location.hash = itemId ? `/${id}/${encodeURIComponent(itemId)}` : `/${id}`;
  };
  const section = SECTIONS.find((s) => s.id === current)!;
  const Active = section.Component;
  const pendingCount = pending.data?.length ?? 0;
  const micOpen = useMicOpen();
  const shortcuts = useShortcuts(navigate as (s: string) => void, current);

  return (
    <div className={`shell ${railExpanded ? 'shell--rail-expanded' : ''} ${drawerOpen ? 'shell--drawer-open' : ''}`}>
      <a className="skip-link" href="#main">
        Naar inhoud
      </a>
      <header ref={bar} className="statusbar">
        <div className="statusbar__brand">
          <button
            ref={menuButton}
            type="button"
            className="menu-btn"
            aria-label="Menu openen"
            aria-expanded={drawerOpen}
            aria-controls="rail"
            onClick={() => setDrawerOpen(true)}
          >
            <span aria-hidden="true" />
          </button>
          <span className="statusbar__mark" aria-hidden="true" />
          <div>
            <div className="statusbar__name">Second Brain OS</div>
            <div className="statusbar__sub mono">persoonlijke werkplek</div>
          </div>
        </div>
        <Clock />
        <div className="statusbar__signals" aria-label="Systeemstatus">
          {health.error ? (
            <StatusDot tone={starting ? 'amber' : 'rose'} label={starting ? 'API start op…' : 'API offline'} />
          ) : health.data ? (
            <>
              <ModeBadge mode={health.data.mode} onClick={() => navigate('settings')} />
              <StatusDot tone={health.stale ? 'amber' : 'mint'} label={health.stale ? 'API: verbinding weggevallen' : 'API online'} />
              {status.data?.providers
                .filter((p) => p.provider !== 'video')
                .map((p) => (
                  <StatusDot key={p.provider} tone={connectionTone(p.state, p.stale)} label={`${p.provider}: ${connectionLabel(p.state, p.stale)}`} />
                ))}
            </>
          ) : (
            <StatusDot tone="neutral" label="verbinden…" />
          )}
          {micOpen && (
            <span className="statusbar__mic" role="status">
              <span className="ptt__rec" aria-hidden="true" /> Microfoon aan
            </span>
          )}
          {budgetLevel >= 50 && (
            <button type="button" className={`statusbar__budget statusbar__budget--${budgetLevel}`} onClick={() => navigate('costs')}>
              {budgetLevel === 100 ? 'Budget op' : `${budgetLevel}% van budget`}
            </button>
          )}
          {usage.data?.settings && (
            <button
              type="button"
              className={`statusbar__pause ${paused ? 'is-paused' : ''}`}
              onClick={() => void togglePause()}
              disabled={pausing}
              aria-pressed={paused}
              title={paused ? 'Alles hervatten' : 'Alles pauzeren: geen modelaanroepen, geen nieuwe opdrachten en geen automations'}
            >
              {paused ? '▶ Hervatten' : '❚❚ Pauze'}
            </button>
          )}
          {guardOk &&
            (killOn ? (
              <button type="button" className="statusbar__kill is-on" onClick={() => navigate('trading')} title="De kill switch staat aan. Uitzetten kan in Trading Lab, met bevestiging.">
                ■ Trading gestopt
              </button>
            ) : (
              <button type="button" className="statusbar__kill" onClick={() => void stopTrading()} disabled={killing} title="Kill switch: stopt meteen alle trading-acties, ook paper trading. Uitzetten kan alleen in Trading Lab, met bevestiging.">
                ■ Stop trading
              </button>
            ))}
          <button type="button" className={`statusbar__approvals ${pendingCount ? 'has-pending' : ''}`} onClick={() => navigate('approvals')}>
            {pendingCount} wacht op goedkeuring
          </button>
        </div>
      </header>

      {drawerOpen && <button type="button" className="rail-backdrop" aria-label="Menu sluiten" tabIndex={-1} onClick={() => closeDrawer()} />}
      <nav ref={rail} id="rail" className={`rail ${railExpanded ? 'is-expanded' : ''} ${drawerOpen ? 'is-open' : ''}`} aria-label="Hoofdnavigatie">
        <button
          type="button"
          className="rail__toggle"
          onClick={() => (drawerOpen ? closeDrawer() : toggleRail())}
          aria-label={drawerOpen ? 'Menu sluiten' : railExpanded ? 'Menu inklappen' : 'Menu uitklappen'}
          aria-expanded={drawerOpen || railExpanded}
          title={drawerOpen ? 'Menu sluiten' : railExpanded ? 'Inklappen' : 'Uitklappen'}
        >
          <span className="rail__toggle-icon" aria-hidden="true" />
        </button>
        {GROUPS.map((g) => (
          <div key={g.id} className="rail__group" role="group" aria-labelledby={`rail-g-${g.id}`}>
            <div id={`rail-g-${g.id}`} className="rail__group-label">
              {g.label}
            </div>
            <ul>
              {SECTIONS.filter((s) => s.group === g.id).map((s) => (
                <li key={s.id}>
                  <a href={`#/${s.id}`} aria-current={s.id === current ? 'page' : undefined} className="rail__link" title={railExpanded || drawerOpen ? undefined : s.label}>
                    <span className="rail__glyph" aria-hidden="true">
                      {s.glyph}
                    </span>
                    <span className="rail__label">{s.label}</span>
                    {s.id === 'approvals' && pendingCount > 0 && <span className="rail__badge">{pendingCount}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <button type="button" className="rail__shortcuts link-btn small" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))}>
          <span className="rail__label">Sneltoetsen</span> <kbd>?</kbd>
        </button>
      </nav>

      <main id="main" className="main" tabIndex={-1}>
        {update && (
          <div className="app-notice" role="status">
            <span>Er is een nieuwe versie van Second Brain OS.</span>
            <Button small variant="primary" onClick={update}>
              Nu bijwerken
            </Button>
          </div>
        )}
        {!online && (
          <div className="app-notice app-notice--offline" role="status">
            Je bent offline. De app-shell werkt, maar je gegevens laden pas weer als de verbinding terug is.
          </div>
        )}
        {online && starting && (
          <div className="app-notice app-notice--offline" role="status">
            De API start nog op. Na het opstarten van je Mac kan dat een paar minuten duren. De app probeert het elke paar seconden opnieuw en gaat vanzelf verder.
          </div>
        )}
        {mode === 'demo' && <DemoBanner />}
        <Active key={epoch} health={health.data} mode={mode} status={status} navigate={navigate} offline={!online || !!health.error} />
      </main>
      {shortcuts.helpOpen && <ShortcutHelp onClose={shortcuts.closeHelp} />}
    </div>
  );
}
