import { Chip, Panel } from '@sbos/ui';
import { api } from '../api';
import { useApi } from '../useApi';

/** Skills Claude Code uses when it works on this dashboard. Shown here, not run here. */
export function ClaudeSkills() {
  const { data } = useApi(() => api.claudeSkills(), []);
  if (!Array.isArray(data) || !data.length) return null;
  return (
    <Panel title={`Skills van Claude Code (${data.length})`}>
      <p className="muted small">Deze gebruikt Claude als je in de Claude-app aan je kanaal of dashboard werkt. Je agents hier gebruiken ze niet.</p>
      <ul className="mini-list">
        {data.map((s) => (
          <li key={`${s.kind}-${s.name}`}>
            <span>
              {s.name} <Chip tone="neutral">{s.kind === 'plugin' ? 'pakket' : 'skill'}</Chip>
            </span>
            <span className="muted small">{s.description}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
