import { fireEvent, render, screen } from '@testing-library/react';
import { Button, Clock, ConnectionBadge, DemoBanner, EmptyState, ErrorState, KnowledgeGraph, ModeBadge, OriginBadge, Panel, RiskBadge, StaleNotice, layoutGraph, placeLabels } from '../src';

describe('OriginBadge', () => {
  it.each([
    ['graphify', 'Graphify'],
    ['memory', 'lokaal geheugen'],
    ['github', 'GitHub'],
    ['user', 'jouw invoer'],
    ['model', 'model'],
    ['demo', 'DEMO DATA'],
  ] as const)('shows %s as "%s" with an accessible prefix', (origin, label) => {
    render(<OriginBadge origin={origin} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText('Bron:')).toHaveClass('sr-only');
  });
});

describe('states', () => {
  it('error state is an alert with retry', () => {
    const retry = vi.fn();
    render(<ErrorState error="API weg" onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('API weg');
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(retry).toHaveBeenCalled();
  });

  it('empty state and demo banner render their text', () => {
    render(
      <>
        <EmptyState title="Niets hier" />
        <DemoBanner />
      </>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Niets hier');
    expect(screen.getByRole('note')).toHaveTextContent('DEMO DATA');
  });
});

describe('Panel, Button, RiskBadge, Clock', () => {
  it('labels the panel by its title', () => {
    render(<Panel title="Doelen">x</Panel>);
    expect(screen.getByRole('region', { name: 'Doelen' })).toBeInTheDocument();
  });
  it('buttons default to type=button', () => {
    render(<Button>Klik</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
  it('risk badge uses words, not only colour', () => {
    render(<RiskBadge risk="high" />);
    expect(screen.getByText('hoog risico')).toBeInTheDocument();
  });
  it('clock renders a machine-readable time', () => {
    render(<Clock now={new Date('2026-12-17T09:05:00Z')} />);
    expect(screen.getByText((_, el) => el?.tagName === 'TIME')).toHaveAttribute('datetime', '2026-12-17T09:05:00.000Z');
  });
});

describe('KnowledgeGraph', () => {
  const nodes = [
    { id: 'g', label: 'Doel', kind: 'goal' as const, origin: 'user' },
    { id: 'p', label: 'Project', kind: 'project' as const, origin: 'demo' },
    { id: 't', label: 'Taak', kind: 'task' as const, origin: 'user' },
  ];

  it('places kinds on their own rings', () => {
    const pos = layoutGraph(nodes);
    const dist = (id: string) => Math.hypot(pos.get(id)!.x - 300, pos.get(id)!.y - 300);
    expect(dist('g')).toBeLessThan(dist('p'));
    expect(dist('p')).toBeLessThan(dist('t'));
  });

  it('renders accessible, keyboard-selectable nodes', () => {
    const onSelect = vi.fn();
    render(<KnowledgeGraph nodes={nodes} edges={[{ from: 't', to: 'p', type: 'part_of' }]} onSelect={onSelect} />);
    // group, not img: an img role would hide the node buttons from screen readers
    expect(screen.getByRole('group', { name: /3 items en 1 relaties/ })).toBeInTheDocument();
    const project = screen.getByRole('button', { name: /Project \(project\), demodata/ });
    fireEvent.keyDown(project, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('p');
  });
});

describe('graph labels', () => {
  it('never draws two labels on top of each other', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, label: `Item ${i}`, kind: 'inbox' as const, origin: 'user' }));
    const labels = [...placeLabels(layoutGraph(many)).values()];
    for (const side of ['start', 'end']) {
      const ys = labels.filter((l) => l.anchor === side).map((l) => l.y).sort((a, b) => a - b);
      ys.slice(1).forEach((y, i) => expect(y - ys[i]).toBeGreaterThanOrEqual(19));
    }
  });

  it('shows how many identical items a node stands for', () => {
    render(<KnowledgeGraph nodes={[{ id: 'a', label: 'Korte video', kind: 'idea', origin: 'user', count: 5 }]} edges={[]} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /Korte video \(idea\), 5 gelijke items/ })).toHaveTextContent('×5');
  });
});

describe('status components', () => {
  it('connection badge uses words for every state', () => {
    render(
      <>
        <ConnectionBadge state="connected" />
        <ConnectionBadge state="not_configured" />
        <ConnectionBadge state="error" />
        <ConnectionBadge state="connected" stale />
      </>,
    );
    for (const t of ['verbonden', 'niet geconfigureerd', 'fout', 'verouderd']) expect(screen.getByText(t)).toBeInTheDocument();
  });

  it('mode badge and stale notice', () => {
    const retry = vi.fn();
    render(
      <>
        <ModeBadge mode="demo" />
        <StaleNotice updatedAt={new Date('2026-12-17T09:05:00')} onRetry={retry} />
      </>,
    );
    expect(screen.getByRole('button', { name: /Modus: Demo/ })).toHaveTextContent('DEMO MODE');
    expect(screen.getByRole('status')).toHaveTextContent('laatst bijgewerkt om 09:05');
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(retry).toHaveBeenCalled();
  });
});
