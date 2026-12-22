import { render, screen, fireEvent, within } from '@testing-library/react';
import { BrainCore } from '../src/home/BrainCore';
import { zoomed } from '../src/home/BrainCanvas';
import { BRAIN_REGIONS, buildBrain, regionOf } from '../src/home/brainModel';

describe('brain model', () => {
  it('has the eight areas where you asked for them', () => {
    expect(BRAIN_REGIONS.map((r) => [r.label, r.place])).toEqual([
      ['Trading', 'linker voorkant'],
      ['Video', 'rechter voorkant'],
      ['Werk en Projecten', 'linkerzijde'],
      ['Marketing en Social Media', 'rechterzijde'],
      ['YouTube en Content', 'bovenkant'],
      ['Command Center en Jarvis', 'midden'],
      ['Files, Knowledge en Memory', 'achterkant'],
      ['Automations en Goals', 'onderkant'],
    ]);
  });

  it('puts points in the right area by where they sit', () => {
    expect(regionOf([-0.4, 0.1, 0.8], 'cortex')).toBe('trading');
    expect(regionOf([0.4, 0.1, 0.8], 'cortex')).toBe('video');
    expect(regionOf([-0.8, 0, 0], 'cortex')).toBe('work');
    expect(regionOf([0.8, 0, 0], 'cortex')).toBe('marketing');
    expect(regionOf([0, 0.7, 0], 'cortex')).toBe('top');
    expect(regionOf([0, 0.2, -0.9], 'cortex')).toBe('back');
    expect(regionOf([0, -0.5, 0], 'temporal')).toBe('bottom');
    expect(regionOf([0, 0, 0], 'core')).toBe('core');
    expect(regionOf([0, 0, -0.6], 'cerebellum')).toBe('bottom');
  });

  it('builds the same brain every time, with every area present and linked', () => {
    const a = buildBrain();
    const b = buildBrain();
    expect(a.nodes.length).toBe(b.nodes.length);
    expect(a.nodes[10].p).toEqual(b.nodes[10].p);
    const regions = new Set(a.nodes.map((n) => n.region));
    expect([...regions].sort()).toEqual(BRAIN_REGIONS.map((r) => r.id).sort());
    expect(a.edges.length).toBeGreaterThan(a.nodes.length);
  });
});

describe('glass brain look', () => {
  it('has gyri lines over the cortex and a field of stars, the same every time', () => {
    const a = buildBrain();
    const b = buildBrain();
    expect(a.strands.length).toBeGreaterThan(30);
    expect(a.strands.every((st) => st.pts.length > 6)).toBe(true);
    expect(a.stars.length).toBeGreaterThan(80);
    expect(a.stars.some((st) => st.gold)).toBe(true);
    expect(JSON.stringify(a.strands[3])).toBe(JSON.stringify(b.strands[3]));
  });
});

describe('interactive brain', () => {
  const setup = () => {
    const onCommand = vi.fn();
    const onVoice = vi.fn();
    render(<BrainCore state="ready" detail="Klaar voor je volgende opdracht." counts={{ trading: 2, werk: 1, projects: undefined, goals: 3 }} onCommand={onCommand} onVoice={onVoice} />);
    return { onCommand, onVoice };
  };

  it('keeps the status readable and offers zoom and reset buttons', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Klaar' })).toBeInTheDocument();
    const controls = screen.getByRole('group', { name: 'Brein bedienen' });
    expect(within(controls).getByText('100%')).toBeInTheDocument();
    fireEvent.click(within(controls).getByRole('button', { name: 'Inzoomen' }));
    expect(within(controls).getByText('125%')).toBeInTheDocument();
    fireEvent.click(within(controls).getByRole('button', { name: 'Uitzoomen' }));
    expect(within(controls).getByText('100%')).toBeInTheDocument();
    fireEvent.click(within(controls).getByRole('button', { name: 'Inzoomen' }));
    fireEvent.click(within(controls).getByRole('button', { name: 'Reset' }));
    expect(within(controls).getByText('100%')).toBeInTheDocument();
  });

  it('opens an area with its links and real counts; unknown counts are a dash', () => {
    setup();
    const areas = screen.getByRole('list', { name: 'Hersengebieden' });
    fireEvent.click(within(areas).getByRole('button', { name: 'Werk en Projecten' }));
    const panel = screen.getByRole('region', { name: 'Werk en Projecten' });
    // compact: status, the next step, and one button to the module
    expect(within(panel).getByRole('link', { name: 'Open Projecten' })).toHaveAttribute('href', '#/projects');
    expect(panel.querySelector('.region-panel__status')).not.toBeNull();
    expect(panel.querySelector('.region-panel__next')?.textContent).not.toBe('');
    expect(within(panel).getByText('Huidige taak')).toBeInTheDocument();
    expect(within(panel).getByText('laden…')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /^Werk/ })).toHaveAttribute('href', '#/brain?tag=werk');
    expect(within(panel).getByRole('link', { name: /^Werk/ })).toHaveTextContent('1');
    expect(screen.getByRole('heading', { name: 'Werk en Projecten' })).toHaveFocus();
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Werk en Projecten' })).toBeNull();
    expect(within(areas).getByRole('button', { name: 'Werk en Projecten' })).toHaveFocus();
  });

  it('the middle opens the command bar and Jarvis', () => {
    const { onCommand, onVoice } = setup();
    const areas = screen.getByRole('list', { name: 'Hersengebieden' });
    fireEvent.click(within(areas).getByRole('button', { name: 'Command Center en Jarvis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Opdracht typen' }));
    expect(onCommand).toHaveBeenCalledTimes(1);
    fireEvent.click(within(areas).getByRole('button', { name: 'Command Center en Jarvis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Praten met Jarvis' }));
    expect(onVoice).toHaveBeenCalledTimes(1);
  });

  it('every area links to an existing section', () => {
    setup();
    const areas = screen.getByRole('list', { name: 'Hersengebieden' });
    const hrefs: string[] = [];
    for (const r of BRAIN_REGIONS) {
      fireEvent.click(within(areas).getByRole('button', { name: r.label }));
      screen.getByRole('region', { name: r.label }).querySelectorAll('a').forEach((a) => hrefs.push(a.getAttribute('href')!));
    }
    const sections = ['brain', 'trading', 'video', 'projects', 'marketing', 'social', 'youtube', 'content', 'memory', 'automations', 'agents'];
    expect(hrefs.every((h) => sections.includes(h.slice(2).split(/[?/]/)[0]))).toBe(true);
    expect(hrefs).toContain('#/brain?kind=goal');
  });
});

describe('zoom buttons', () => {
  it('let a turn that still runs finish, and otherwise keep the current view', () => {
    const now = { yaw: 0.2, pitch: 0, zoom: 1 };
    expect(zoomed(now, { yaw: 1.5, pitch: 0.4, zoom: 1.12 }, 1.2)).toEqual({ yaw: 1.5, pitch: 0.4, zoom: 1.12 * 1.2 });
    expect(zoomed(now, null, 1.2)).toEqual({ yaw: 0.2, pitch: 0, zoom: 1.2 });
    expect(zoomed(now, null, 100).zoom).toBe(2.6);
  });
});
