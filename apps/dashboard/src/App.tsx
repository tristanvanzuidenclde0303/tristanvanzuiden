import { CostLayer } from './costs/CostLayer';
import { setRate } from './company/labels';
import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import type { AppMode, SystemStatus as SystemStatusData } from '@sbos/types';
import { Button, DemoBanner } from '@sbos/ui';
import { LiveState, SystemStatus } from './components/SystemStatus';
import { api, type Health } from './api';
import { useApi, type ApiState } from './useApi';
import { useOnline, useUpdateAvailable } from './updates';
import { useMicOpen } from './voice/activity';
import { NavIcon } from './components/NavIcon';
import { fly } from './home/flight';
import { REGION_COLOR, SECTION_REGION } from './home/brainModel';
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
import { NightShift } from './sections/NightShift';
import { FacelessStudio } from './sections/FacelessStudio';
import { ShortFactory } from './shorts/ShortFactory';
import { Memory } from './sections/Memory';
import { Settings } from './sections/Settings';
import { ApprovalCenter } from './sections/ApprovalCenter';
import { CompanyOverview } from './company/CompanyOverview';
import { AgentsPage } from './company/AgentsPage';
import { TaskQueue } from './company/TaskQueue';
import { COSTS_CHANGED, Costs } from './company/Costs';
import { AssetLibrary } from './sections/AssetLibrary';
import { Research } from './sections/Research';
import { ToolRegistry } from './company/ToolRegistry';
import { EndOfDay } from './planning/EndOfDay';
import { WeekPlanning } from './planning/WeekPlanning';
import { ScreenCopilot } from './screen/ScreenCopilot';
import { ScreenLight } from './screen/ScreenLight';
import { WakeLight } from './wake/WakeLight';

export interface SectionProps {
  health: Health | undefined;
  /** Current mode; undefined until the API answered. */
  mode: AppMode | undefined;
  status: ApiState<SystemStatusData>;
  /** Go to a section; itemId opens that item where the section supports it (#/brain/<id>). */
  navigate: (id: SectionId, itemId?: string) => void;
  /** True when the API cannot be reached or the browser is offline. */
  offline?: boolean;
}

const SECTIONS = [
  { id: 'command', label: 'Brain View', Component: CommandCenter },
  { id: 'company', label: 'Overview', Component: CompanyOverview },
  { id: 'planning', label: 'Weekplanning', Component: WeekPlanning },
  { id: 'agents', label: 'Agents', Component: AgentsPage },
  { id: 'queue', label: 'Task Queue', Component: TaskQueue },
  { id: 'marketing', label: 'Marketing', Component: MarketingStudio },
  { id: 'content', label: 'Content', Component: ContentStudio },
  { id: 'video', label: 'Video', Component: VideoStudio },
  { id: 'youtube', label: 'YouTube', Component: YouTubeStudio },
  { id: 'faceless', label: 'Faceless Studio', Component: FacelessStudio },
  { id: 'shorts', label: 'Short Factory', Component: ShortFactory },
  { id: 'social', label: 'Social Media', Component: SocialStudio },
  { id: 'trading', label: 'Trading', Component: TradingLab },
  { id: 'screen', label: 'Screen Copilot', Component: ScreenCopilot },
  { id: 'code', label: 'Code', Component: CodeLab },
  { id: 'research', label: 'Research', Component: Research },
  { id: 'memory', label: 'Memory', Component: Memory },
  { id: 'assets', label: 'Asset Library', Component: AssetLibrary },
  { id: 'skills', label: 'Skills', Component: Skills },
  { id: 'automations', label: 'Automations', Component: Automations },
  { id: 'nightshift', label: 'Night Shift', Component: NightShift },
  { id: 'approvals', label: 'Approvals', Component: ApprovalCenter },
  { id: 'settings', label: 'Settings', Component: Settings },
  { id: 'brain', label: 'Second Brain', Component: SecondBrain },
  { id: 'projects', label: 'Projects', Component: Projects },
  { id: 'tools', label: 'Tools', Component: ToolRegistry },
  { id: 'costs', label: 'Kosten', Component: Costs },
] as const satisfies readonly { id: string; label: string; Component: ComponentType<SectionProps> }[];

/** The sidebar, in five named groups. "Files" is the files tab of Memory. */
type NavItem = { label: string; href: string; section: SectionId; tab?: string };
const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Company',
    items: [
      { label: 'Brain View', href: '#/command', section: 'command' },
      { label: 'Overview', href: '#/company', section: 'company' },
      { label: 'Weekplanning', href: '#/planning', section: 'planning' },
      { label: 'Agents', href: '#/agents', section: 'agents' },
      { label: 'Task Queue', href: '#/queue', section: 'queue' },
    ],
  },
  {
    title: 'Studios',
    items: [
      { label: 'Marketing', href: '#/marketing', section: 'marketing' },
      { label: 'Content', href: '#/content', section: 'content' },
      { label: 'Video', href: '#/video', section: 'video' },
      { label: 'YouTube', href: '#/youtube', section: 'youtube' },
      { label: 'Faceless Studio', href: '#/faceless', section: 'faceless' },
      { label: 'Short Factory', href: '#/shorts', section: 'shorts' },
      { label: 'Social Media', href: '#/social', section: 'social' },
    ],
  },
  {
    title: 'Labs',
    items: [
      { label: 'Trading', href: '#/trading', section: 'trading' },
      { label: 'Screen Copilot', href: '#/screen', section: 'screen' },
      { label: 'Code', href: '#/code', section: 'code' },
      { label: 'Research', href: '#/research', section: 'research' },
    ],
  },
  {
    title: 'Knowledge',
    items: [
      { label: 'Memory', href: '#/memory/memories', section: 'memory', tab: 'memories' },
      { label: 'Files', href: '#/memory/files', section: 'memory', tab: 'files' },
      { label: 'Asset Library', href: '#/assets', section: 'assets' },
      { label: 'Skills', href: '#/skills', section: 'skills' },
      { label: 'Tools', href: '#/tools', section: 'tools' },
      { label: 'Second Brain', href: '#/brain', section: 'brain' },
      { label: 'Projects', href: '#/projects', section: 'projects' },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Automations', href: '#/automations', section: 'automations' },
      { label: 'Night Shift', href: '#/nightshift', section: 'nightshift' },
      { label: 'Approvals', href: '#/approvals', section: 'approvals' },
      { label: 'Kosten', href: '#/costs', section: 'costs' },
      { label: 'Settings', href: '#/settings', section: 'settings' },
    ],
  },
];

export type SectionId = (typeof SECTIONS)[number]['id'];


function readHash(): SectionId {
  const id = hashParts().path[0];
  return (SECTIONS.find((s) => s.id === id)?.id ?? 'command') as SectionId;
}

export function App() {
  const [current, setCurrent] = useState<SectionId>(readHash);
  const shown = useRef(current);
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
  const budgetLevel = Math.max(usage.data?.dailyLevel ?? 0, usage.data?.weeklyLevel ?? 0, usage.data?.monthlyLevel ?? 0);
  setRate(usage.data?.eurPerUsd);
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

  // Sidebar: slim by default and expandable on a computer; a slide-out menu on a phone.
  const [railExpanded, setRailExpanded] = useState(false);
  const [, setHashTick] = useState(0);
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
  const toggleRail = () => setRailExpanded((v) => !v);
  // The open sidebar floats over the page: Escape or a click outside closes it.
  useEffect(() => {
    if (!railExpanded) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setRailExpanded(false);
    const onDown = (e: PointerEvent) => !rail.current?.contains(e.target as Node) && setRailExpanded(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [railExpanded]);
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
      const next = readHash();
      fly(shown.current, next, () => {
        setCurrent(next);
        setHashTick((n) => n + 1);
        setDrawerOpen(false);
        setRailExpanded(false);
      });
      shown.current = next;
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
  const memoryTab = current === 'memory' ? hashParts().path[1] : undefined;

  return (
    <div className={`shell ${current === 'command' ? 'shell--brain' : ''} ${railExpanded ? 'shell--rail-expanded' : ''} ${drawerOpen ? 'shell--drawer-open' : ''}`}>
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
          <a className="statusbar__home" href="#/command" aria-label="Second Brain OS, naar Brain View">
            <span className="statusbar__mark" aria-hidden="true" />
            <span className="statusbar__name">Second Brain OS</span>
          </a>
        </div>
        <div className="statusbar__signals">
          {micOpen && (
            <span className="statusbar__mic" role="status">
              <span className="ptt__rec" aria-hidden="true" /> Microfoon aan
            </span>
          )}
          <WakeLight paused={paused} />
          <ScreenLight paused={paused} />
          <LiveState health={health} starting={starting} />
          <button type="button" className={`statusbar__approvals ${pendingCount ? 'has-pending' : ''}`} onClick={() => navigate('approvals')}>
            {pendingCount} <span className="statusbar__approvals-word">{pendingCount === 1 ? 'goedkeuring' : 'goedkeuringen'}</span>
          </button>
          <SystemStatus
            status={status}
            health={health.data}
            paused={paused}
            pausing={pausing}
            budgetLevel={budgetLevel}
            canPause={!!usage.data?.settings}
            onTogglePause={() => void togglePause()}
            navigate={navigate}
          />
          <a className="statusbar__icon" href="#/settings" aria-label="Settings" title="Settings">
            <NavIcon name="settings" />
          </a>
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
        {NAV.map((group) => (
          <ul key={group.title} className="rail__group" aria-label={group.title}>
            <li aria-hidden="true">
              <p className="rail__heading">{group.title}</p>
            </li>
            {group.items.map((n) => {
              const here = n.section === current && (!n.tab || (memoryTab ?? 'files') === n.tab);
              return (
                <li key={n.label}>
                  <a href={n.href} aria-current={here ? 'page' : undefined} className="rail__link" title={railExpanded || drawerOpen ? undefined : n.label}>
                    <span className="rail__glyph" style={{ '--area': `rgb(${REGION_COLOR[SECTION_REGION[n.section] ?? 'core']})` } as CSSProperties}>
                      <NavIcon name={n.tab === 'files' ? 'files' : n.section} />
                    </span>
                    <span className="rail__label">{n.label}</span>
                    {n.section === 'approvals' && pendingCount > 0 && <span className="rail__badge">{pendingCount}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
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
      <CostLayer />
      <EndOfDay />
      {shortcuts.helpOpen && <ShortcutHelp onClose={shortcuts.closeHelp} />}
    </div>
  );
}
