import { render, screen, within } from '@testing-library/react';
import type { CommandRun } from '@sbos/types';
import { CommandRunView } from '../src/components/CommandRunView';

const run: CommandRun = {
  id: 'run_1',
  text: 'Maak vijf marketingideeën',
  status: 'planned',
  intent: { key: 'marketing_ideas', label: 'Marketingideeën', explanation: 'Het taalmodel bedenkt marketingideeën.' },
  skill: { name: 'marketing-planner', version: '1.1.0', description: 'Plant campagnes.' },
  expected: '5 ideeën als conceptnotitie in je Second Brain (tag #marketing). Er wordt niets gepubliceerd.',
  assumptions: [],
  sources: [
    { kind: 'text', label: 'Je opdracht' },
    { kind: 'model', label: 'Het taalmodel', detail: 'schrijft het concept' },
  ],
  uncertainties: ['Er is geen marktonderzoek of data over je doelgroep gebruikt.'],
  approval: { required: false, reason: 'Geen goedkeuring nodig: het resultaat is een concept.' },
  steps: [{ id: 's1', label: '5 marketingideeën bedenken', tool: 'assistant.write', input: {}, policy: 'auto', risk: 'low', external: true, requires: ['model'], sends: 'Je opdracht gaat naar het taalmodel.', status: 'pending' }],
  source: 'command_bar',
  createdAt: '2026-12-17T09:00:00Z',
  updatedAt: '2026-12-17T09:00:00Z',
};

describe('CommandRunView: the plan before anything runs', () => {
  it('shows understood, sources, proposed action, result, uncertainty and approval', () => {
    render(<CommandRunView run={run} onRun={() => {}} onDismiss={() => {}} navigate={() => {}} />);
    const terms = screen.getAllByRole('term').map((t) => t.textContent);
    expect(terms).toEqual(['Begrepen als', 'Bronnen', 'Voorgestelde actie', 'Resultaat', 'Onzeker', 'Goedkeuring']);
    const sources = within(screen.getByText('Bronnen').nextElementSibling as HTMLElement);
    expect(sources.getByText('model')).toBeInTheDocument();
    expect(sources.getByText('jouw tekst')).toBeInTheDocument();
    expect(screen.getByText(/geen marktonderzoek/)).toBeInTheDocument();
    expect(screen.getByText('niet nodig')).toBeInTheDocument();
    expect(screen.getByText(/Gaat naar buiten: Je opdracht gaat naar het taalmodel/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Uitvoeren' })).toHaveFocus();
  });

  it('a run saved before sources existed still renders', () => {
    const old = { ...run, sources: undefined, uncertainties: undefined };
    render(<CommandRunView run={old} onRun={() => {}} onDismiss={() => {}} navigate={() => {}} />);
    expect(screen.queryByText('Bronnen')).toBeNull();
    expect(screen.getByText('Resultaat')).toBeInTheDocument();
  });
});
