import { act, render, screen, fireEvent } from '@testing-library/react';
import { LaptopApp } from '../src/components/LaptopApp';
import { offerUpdate } from '../src/updates';

describe('Laptop-app panel', () => {
  it('in dev it says nothing is cached and offers no offline removal', async () => {
    render(<LaptopApp />);
    expect(await screen.findByText('ontwikkelmodus: geen offline-kopie')).toBeTruthy();
    expect(screen.getByText('draait in de browser')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Offline-kopie verwijderen' })).toBeNull();
  });

  it('offers the browser install prompt and a waiting update', async () => {
    render(<LaptopApp />);
    const prompt = vi.fn(async () => undefined);
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    act(() => void window.dispatchEvent(ev));
    expect(ev.defaultPrevented).toBe(true);
    const apply = vi.fn();
    act(() => offerUpdate(apply));
    expect(screen.getByText('nieuwe versie klaar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nu bijwerken' }));
    expect(apply).toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Installeren als app' })));
    expect(prompt).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Geïnstalleerd');
    expect(screen.queryByRole('button', { name: 'Installeren als app' })).toBeNull();
  });
});
