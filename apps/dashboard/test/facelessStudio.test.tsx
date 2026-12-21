import { render, screen, within } from '@testing-library/react';
import { FacelessStudio, facelessSteps, stepState } from '../src/sections/FacelessStudio';

const status = (states: Record<string, string>) =>
  ({ data: { providers: Object.entries(states).map(([provider, state]) => ({ provider, state, id: provider, detail: '', checkedAt: '' })) } }) as never;

describe('Faceless Studio', () => {
  it('shows the ten steps in order, from Channel Profile to Ready to Publish', () => {
    render(<FacelessStudio status={status({})} mode="live" navigate={vi.fn()} health={undefined} />);
    const steps = within(screen.getByRole('list', { name: 'Pipeline' })).getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(steps).toEqual(['Channel Profile', 'Research', 'Idea', 'Script', 'Voice', 'Visuals', 'Edit', 'Review', 'Export', 'Ready to Publish']);
    expect(screen.getByText(/Er wordt nooit automatisch gepubliceerd/)).toBeInTheDocument();
  });

  it('is honest: without connections it says what is missing, and never claims what is not built', () => {
    const steps = facelessSteps({});
    const part = (step: string, label: string) => steps.find((s) => s.id === step)!.parts.find((p) => p.label === label)!;
    expect(part('profile', 'Kanaalstatistieken')).toMatchObject({ state: 'needs', note: 'YouTube is niet geconfigureerd' });
    expect(part('script', 'AI-scripts').state).toBe('needs');
    expect(part('visuals', 'AI-afbeeldingen').state).toBe('missing');
    expect(part('visuals', 'Gelicentieerde stockbeelden').state).toBe('missing');
    expect(part('voice', 'Stem als audio').state).toBe('missing');
    expect(part('ready', 'Publiceren').note).toMatch(/nooit automatisch/);
  });

  it('marks real connections as working and demo ones as demo', () => {
    const live = facelessSteps({ model: 'connected', video: 'connected', youtube: 'connected' });
    expect(stepState(live.find((s) => s.id === 'edit')!)).toBe('works');
    expect(stepState(live.find((s) => s.id === 'visuals')!)).toBe('needs');
    const demo = facelessSteps({ model: 'demo', video: 'demo', youtube: 'demo' });
    expect(stepState(demo.find((s) => s.id === 'script')!)).toBe('demo');
  });

  it('links every step to the place where you do it', () => {
    render(<FacelessStudio status={status({})} mode="live" navigate={vi.fn()} health={undefined} />);
    expect(screen.getByRole('link', { name: 'Script: naar YouTube · Shorts Factory' })).toHaveAttribute('href', '#/youtube/factory');
    expect(screen.getByRole('link', { name: 'Voice: naar YouTube · Shorts Factory' })).toBeInTheDocument();
    for (const a of screen.getAllByRole('link')) expect(a.getAttribute('href')).toMatch(/^#\//);
  });
});
