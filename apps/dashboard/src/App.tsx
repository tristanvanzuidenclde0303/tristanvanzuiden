import { CostLayer } from './costs/CostLayer';
import { setRate } from './company/labels';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import type { AppMode, SystemStatus as SystemStatusData } from '@sbos/types';
import { Button, DemoBanner } from '@sbos/ui';
import { LiveState, SystemStatus } from './components/SystemStatus';
import { api, type Health } from './api';
import { useApi, type ApiState } from './useApi';
import { useOnline, useUpdateAvailable } from './updates';
import { useMicOpen } from './voice/activity';
import { JarvisGreeting } from './voice/JarvisSetup';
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
  { id: 'command', label: 'Brain View', glyph: '◎', Component: CommandCenter },
  { id: 'company', label: 'Overview', glyph: '▦', Component: CompanyOverview },
  { id: 'agents', label: 'Agents', glyph: '◉', Component: AgentsPage },
  { id: 'queue', label: 'Task Queue', glyph: '☰', Component: TaskQueue },
  { id: 'marketing', label: 'Marketing', glyph: '◈', Component: MarketingStudio },
  { id: 'content', label: 'Content', glyph: '✎', Component: ContentStudio },
  { id: 'video', label: 'Video', glyph: '▷', Component: VideoStudio },
  { id: 'youtube', label: 'YouTube', glyph: '▶', Component: YouTubeStudio },
  { id: 'faceless', label: 'Faceless Studio', glyph: '◐', Component: FacelessStudio },
  { id: 'shorts', label: 'Short Factory', glyph: '▮', Component: ShortFactory },
  { id: 'social', label: 'Social Media', glyph: '❖', Component: SocialStudio },
  { id: 'trading', label: 'Trading', glyph: '◬', Component: TradingLab },
  { id: 'code', label: 'Code', glyph: '⌥', Component: CodeLab },
  { id: 'research', label: 'Research', glyph: '⌕', Component: Research },
  { id: 'memory', label: 'Memory', glyph: '⛁', Component: Memory },
  { id: 'assets', label: 'Asset Library', glyph: '◫', Component: AssetLibrary },
  { id: 'skills', label: 'Skills', glyph: '✦', Component: Skills },
  { id: 'automations', label: 'Automations', glyph: '↻', Component: Automations },
  { id: 'nightshift', label: 'Night Shift', glyph: '☾', Component: NightShift },
  { id: 'approvals', label: 'Approvals', glyph: '✓', Component: ApprovalCenter },
  { id: 'settings', label: 'Settings', glyph: '⚙', Component: Settings },
  { id: 'brain', label: 'Second Brain', glyph: '◇', Component: SecondBrain },
  { id: 'projects', label: 'Projects', glyph: '▤', Component: Projects },
  { id: 'tools', label: 'Tools', glyph: '⚒', Component: ToolRegistry },
  { id: 'costs', label: 'Kosten', glyph: '¤', Component: Costs },
] as const satisfies readonly { id: string; label: string; glyph: string; Component: ComponentType<SectionProps> }[];

/** The sidebar, in five named groups. "Files" is the files tab of Memory. */
type NavItem = { label: string; glyph: string; href: string; section: string; tab?: string };
const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Company',
    items: [
      { label: 'Brain View', glyph: '◎', href: '#/command', section: 'command' },
      { label: 'Overview', glyph: '▦', href: '#/company', section: 'company' },
      { label: 'Agents', glyph: '◉', href: '#/agents', section: 'agents' },
      { label: 'Task Queue', glyph: '☰', href: '#/queue', section: 'queue' },
    ],
  },
  {
    title: 'Studios',
    items: [
      { label: 'Marketing', glyph: '◈', href: '#/marketing', section: 'marketing' },
      { label: 'Content', glyph: '✎', href: '#/content', section: 'content' },
      { label: 'Video', glyph: '▷', href: '#/video', section: 'video' },
      { label: 'YouTube', glyph: '▶', href: '#/youtube', section: 'youtube' },
      { label: 'Faceless Studio', glyph: '◐', href: '#/faceless', section: 'faceless' },
      { label: 'Short Factory', glyph: '▮', href: '#/shorts', section: 'shorts' },
      { label: 'Social Media', glyph: '❖', href: '#/social', section: 'social' },
    ],
  },
  {
    title: 'Labs',
    items: [
      { label: 'Trading', glyph: '◬', href: '#/trading', section: 'trading' },
      { label: 'Code', glyph: '⌥', href: '#/code', section: 'code' },
      { label: 'Research', glyph: '⌕', href: '#/research', section: 'research' },
    ],
  },
  {
    title: 'Knowledge',
    items: [
      { label: 'Memory', glyph: '⛁', href: '#/memory/memories', section: 'memory', tab: 'memories' },
      { label: 'Files', glyph: '▣', href: '#/memory/files', section: 'memory', tab: 'files' },
      { label: 'Asset Library', glyph: '◫', href: '#/assets', section: 'assets' },
      { label: 'Skills', glyph: '✦', href: '#/skills', section: 'skills' },
      { label: 'Tools', glyph: '⚒', href: '#/tools', section: 'tools' },
      { label: 'Second Brain', glyph: '◇', href: '#/brain', section: 'brain' },
      { label: 'Projects', glyph: '▤', href: '#/projects', section: 'projects' },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Automations', glyph: '↻', href: '#/automations', section: 'automations' },
      { label: 'Night Shift', glyph: '☾', href: '#/nightshift', section: 'nightshift' },
      { label: 'Approvals', glyph: '✓', href: '#/approvals', section: 'approvals' },
      { label: 'Kosten', glyph: '¤', href: '#/costs', section: 'costs' },
      { label: 'Settings', glyph: '⚙', href: '#/settings', section: 'settings' },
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
      setCurrent(readHash());
      setHashTick((n) => n + 1);
      setDrawerOpen(false);
      setRailExpanded(false);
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
      {mode === 'live' && <JarvisGreeting />}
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
            ⚙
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
                    <span className="rail__glyph" aria-hidden="true">
                      {n.glyph}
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
      {shortcuts.helpOpen && <ShortcutHelp onClose={shortcuts.closeHelp} />}
    </div>
  );
}
