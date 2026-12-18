import { useEffect, useState, type ComponentType } from 'react';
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
  { id: 'command', label: 'Command Center', glyph: '◎', Component: CommandCenter },
  { id: 'brain', label: 'Second Brain', glyph: '◇', Component: SecondBrain },
  { id: 'content', label: 'Content Studio', glyph: '✎', Component: ContentStudio },
  { id: 'marketing', label: 'Marketing Studio', glyph: '◈', Component: MarketingStudio },
  { id: 'social', label: 'Social Media Studio', glyph: '❖', Component: SocialStudio },
  { id: 'youtube', label: 'YouTube Studio', glyph: '▶', Component: YouTubeStudio },
  { id: 'video', label: 'Video Studio', glyph: '▷', Component: VideoStudio },
  { id: 'code', label: 'Code Lab', glyph: '⌥', Component: CodeLab },
  { id: 'trading', label: 'Trading Lab', glyph: '◬', Component: TradingLab },
  { id: 'projects', label: 'Projects', glyph: '▤', Component: Projects },
  { id: 'skills', label: 'Skills', glyph: '✦', Component: Skills },
  { id: 'automations', label: 'Automations', glyph: '↻', Component: Automations },
  { id: 'memory', label: 'Memory', glyph: '⛁', Component: Memory },
  { id: 'settings', label: 'Settings', glyph: '⚙', Component: Settings },
  { id: 'approvals', label: 'Approval Center', glyph: '✓', Component: ApprovalCenter },
] as const satisfies readonly { id: string; label: string; glyph: string; Component: ComponentType<SectionProps> }[];

export type SectionId = (typeof SECTIONS)[number]['id'];

function readHash(): SectionId {
  const id = hashParts().path[0];
  return (SECTIONS.find((s) => s.id === id)?.id ?? 'command') as SectionId;
}

export function App() {
  const [current, setCurrent] = useState<SectionId>(readHash);
  const health = useApi(() => api.health(), [], 15_000);
  const mode = health.data?.mode;
  const status = useApi(() => api.status(), [mode], 60_000);
  const update = useUpdateAvailable();
  const online = useOnline();
  const pending = useApi(() => api.approvals('pending'), [current], 10_000);

  useEffect(() => {
    const onHash = () => setCurrent(readHash());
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
    <div className="shell">
      <a className="skip-link" href="#main">
        Naar inhoud
      </a>
      <header className="statusbar">
        <div className="statusbar__brand">
          <span className="statusbar__mark" aria-hidden="true" />
          <div>
            <div className="statusbar__name">Second Brain OS</div>
            <div className="statusbar__sub mono">persoonlijke werkplek</div>
          </div>
        </div>
        <Clock />
        <div className="statusbar__signals" aria-label="Systeemstatus">
          {health.error ? (
            <StatusDot tone="rose" label="API offline" />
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
          <button type="button" className={`statusbar__approvals ${pendingCount ? 'has-pending' : ''}`} onClick={() => navigate('approvals')}>
            {pendingCount} wacht op goedkeuring
          </button>
        </div>
      </header>

      <nav className="rail" aria-label="Hoofdnavigatie">
        <ul>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#/${s.id}`} aria-current={s.id === current ? 'page' : undefined} className="rail__link">
                <span className="rail__glyph" aria-hidden="true">
                  {s.glyph}
                </span>
                <span className="rail__label">{s.label}</span>
                {s.id === 'approvals' && pendingCount > 0 && <span className="rail__badge">{pendingCount}</span>}
              </a>
            </li>
          ))}
        </ul>
        <button type="button" className="rail__shortcuts link-btn small" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))}>
          Sneltoetsen <kbd>?</kbd>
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
        {mode === 'demo' && <DemoBanner />}
        <Active health={health.data} mode={mode} status={status} navigate={navigate} offline={!online || !!health.error} />
      </main>
      {shortcuts.helpOpen && <ShortcutHelp onClose={shortcuts.closeHelp} />}
    </div>
  );
}
