import { render, screen, within } from '@testing-library/react';
import type { JobReport } from '@sbos/types';
import { FinalReport } from '../src/company/FinalReport';

const report: JobReport = {
  summary: 'Eindrapport: alle 2 deeltaken zijn klaar (Work Agent, Research Agent).',
  done: ['Work Agent: drie taken gepland', 'Research Agent: vijf bronnen gevonden'],
  sources: [
    { kind: 'memory', label: 'Je eigen Second Brain', detail: 'taken' },
    { kind: 'graphify', label: 'Graphify', detail: 'repo-overzicht' },
    { kind: 'model', label: 'Claude Sonnet' },
  ],
  uncertainties: ['Niet afgerond: 3. Posts (Social Media Agent)'],
  usage: { calls: 4, inputTokens: 2000, outputTokens: 800, costUsd: 0.06 },
  at: '2026-12-21T11:00:00Z',
};

describe('Jarvis final report', () => {
  it('shows what was done, every source with where it came from, what is open, and the cost', () => {
    render(<FinalReport report={report} title="Eindrapport van Jarvis" />);
    const r = screen.getByRole('region', { name: 'Eindrapport van Jarvis' });
    expect(within(r).getByText(report.summary)).toBeInTheDocument();
    expect(within(r).getByText('✓ Work Agent: drie taken gepland')).toBeInTheDocument();
    // where data came from is always visible: own memory, Graphify or a model
    expect(within(r).getByText('eigen memory')).toBeInTheDocument();
    expect(within(r).getByText('Graphify', { selector: '.origin-chip' })).toBeInTheDocument();
    expect(within(r).getByText('model')).toBeInTheDocument();
    expect(within(r).getByText('Niet afgerond: 3. Posts (Social Media Agent)')).toBeInTheDocument();
    expect(within(r).getByRole('heading', { name: 'Kosten' }).nextElementSibling?.textContent).toMatch(/4/);
  });

  it('says so when nothing was used or left open', () => {
    render(<FinalReport report={{ ...report, done: [], sources: [], uncertainties: [] }} />);
    expect(screen.getByText('Niets afgerond.')).toBeInTheDocument();
    expect(screen.getByText('Geen bronnen gebruikt.')).toBeInTheDocument();
    expect(screen.getByText('Niets open.')).toBeInTheDocument();
  });
});
