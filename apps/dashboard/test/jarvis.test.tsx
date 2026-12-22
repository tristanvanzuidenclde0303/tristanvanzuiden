import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError, api } from '../src/api';
import { act } from '@testing-library/react';
import { JarvisButton } from '../src/voice/JarvisButton';
import { Intro } from '../src/intro/Intro';
import { JarvisGreeting } from '../src/voice/JarvisSetup';
import { PushToTalk } from '../src/voice/PushToTalk';
import { jarvisIsOn, setJarvis } from '../src/voice/jarvis';
import { getVoiceProviderId } from '../src/voice';
import type { ListenHandlers, VoiceProvider } from '../src/voice/VoiceProvider';

const played: string[] = [];
class FakeAudio {
  onended?: () => void;
  constructor(readonly src: string) {}
  play = async () => void played.push(this.src);
  pause = vi.fn();
}
beforeEach(() => {
  played.length = 0;
  localStorage.clear();
  vi.stubGlobal('Audio', FakeAudio);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));

describe('the Jarvis voice', () => {
  it('starts only on a click, can be stopped, and plays the same text again without paying twice', async () => {
    const say = vi.spyOn(api, 'say').mockResolvedValue({ audio: btoa('RIFF') });
    render(<JarvisButton text="Goedenavond." />);
    expect(say).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Jarvis-stem' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop Jarvis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Jarvis-stem' }));
    await waitFor(() => expect(played).toHaveLength(2));
    expect(say).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledWith('Goedenavond.', 'nl');
  });

  it('stays quiet when you say no to the costs, and explains a real problem', async () => {
    const say = vi.spyOn(api, 'say').mockRejectedValueOnce(new ApiError(428, 'Niet gestart.'));
    render(<JarvisButton text="Hallo." />);
    fireEvent.click(screen.getByRole('button', { name: 'Jarvis-stem' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Jarvis-stem' })).toBeEnabled());
    expect(screen.queryByRole('alert')).toBeNull();
    say.mockRejectedValueOnce(new ApiError(409, 'Zet ElevenLabs aan.'));
    fireEvent.click(screen.getByRole('button', { name: 'Jarvis-stem' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Zet ElevenLabs aan.');
    expect(played).toEqual([]);
  });
});

/** Sound that ends at once, and only plays after a click when `locked`. */
let locked = false;
let sounds = 0;
class FakeContext extends EventTarget {
  state = locked ? 'suspended' : 'running';
  destination = {};
  resume = async () => {
    if (locked) return;
    this.state = 'running';
    this.dispatchEvent(new Event('statechange'));
  };
  decodeAudioData = async () => ({});
  createAnalyser = () => ({ connect: () => undefined, getFloatTimeDomainData: () => undefined });
  createBufferSource() {
    const s = { buffer: null, connect: () => undefined, stop: () => undefined, onended: undefined as undefined | (() => void), start: () => (sounds++, setTimeout(() => s.onended?.(), 0)) };
    return s;
  }
}
const mic = (heard: string, confidence = 0.95) => {
  let h: ListenHandlers | undefined;
  const free: string[] = [];
  const p: VoiceProvider = { id: 'browser', label: 't', privacyNote: '', demo: false, isSupported: () => true, startListening: (x) => void (h = x), stopListening: () => (h?.onFinal(heard, { confidence }), (h = undefined)), speak: (t, end) => (free.push(t), end()), stopSpeaking: () => undefined };
  return { p, free };
};
const talk = async () => {
  const b = screen.getByRole('button', { name: /Ingedrukt houden/ });
  await act(async () => void fireEvent.pointerDown(b, { pointerId: 1, button: 0 }));
  await act(async () => void fireEvent.pointerUp(b, { pointerId: 1 }));
};

describe('Jarvis talks along', () => {
  beforeEach(() => {
    sessionStorage.clear();
    sounds = 0;
    locked = true;
    vi.stubGlobal('AudioContext', FakeContext);
    vi.spyOn(api, 'voiceTurns').mockResolvedValue([]);
    vi.spyOn(api, 'saveVoiceTurn').mockResolvedValue({} as never);
  });
  afterEach(() => act(() => setJarvis(false)));

  it('is off until you agree, and says what it costs', () => {
    const say = vi.spyOn(api, 'say').mockResolvedValue({ audio: btoa('x') });
    render(<><JarvisGreeting /><PushToTalk mode="live" compact /></>);
    expect(say).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Praat met Jarvis' }));
    expect(screen.getByText(/ongeveer 1 cent/)).toBeInTheDocument();
    expect(jarvisIsOn()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Akkoord, zet Jarvis aan' }));
    expect(jarvisIsOn()).toBe(true);
    expect(getVoiceProviderId()).toBe('browser');
    expect(say).toHaveBeenCalledWith('Hello boss. Want to go to work?', 'en', 0.03);
  });

  it('waits for your first click when the browser blocks sound, says hello once, and pays for it once', async () => {
    const say = vi.spyOn(api, 'say').mockResolvedValue({ audio: btoa('x') });
    act(() => setJarvis(true));
    const first = render(<JarvisGreeting />);
    await waitFor(() => expect(localStorage.getItem('sbos.jarvisHello')).toBeTruthy());
    expect(sounds).toBe(0);
    locked = false;
    await act(async () => void fireEvent.pointerDown(window));
    await waitFor(() => expect(sounds).toBe(1));
    first.unmount();
    render(<JarvisGreeting />);
    sessionStorage.clear(); // the app is opened again
    render(<JarvisGreeting />);
    await waitFor(() => expect(sounds).toBe(2));
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('answers a clear question aloud at once, and remembers the conversation', async () => {
    locked = false;
    act(() => setJarvis(true));
    vi.spyOn(api, 'command').mockResolvedValue({ run: { id: 'r', chat: true } as never, reply: '', needsConfirmation: false });
    const chat = vi.spyOn(api, 'chat').mockResolvedValue({ reply: 'Parijs, boss.', origin: 'model' });
    const say = vi.spyOn(api, 'say').mockResolvedValue({ audio: btoa('x') });
    const { p, free } = mic('wat is de hoofdstad van Frankrijk');
    render(<PushToTalk provider={p} compact />);
    await talk();
    expect(await screen.findByText('Parijs, boss.')).toBeInTheDocument();
    await waitFor(() => expect(sounds).toBe(1));
    expect(say).toHaveBeenCalledWith('Parijs, boss.', 'nl', 0.03);
    await talk();
    await waitFor(() => expect(chat).toHaveBeenCalledTimes(2));
    expect(chat.mock.calls[1][2]).toEqual([{ you: 'wat is de hoofdstad van Frankrijk', jarvis: 'Parijs, boss.' }]);
    expect(free).toEqual([]);
  });

  it('checks unclear speech with you first, and never runs a change by itself', async () => {
    locked = false;
    act(() => setJarvis(true));
    vi.spyOn(api, 'say').mockResolvedValue({ audio: btoa('x') });
    const command = vi.spyOn(api, 'command').mockResolvedValue({ run: { id: 'r', intent: { label: 'Nieuwe taak' }, skill: { name: 's' }, steps: [], approval: { required: false } } as never, reply: '', needsConfirmation: true });
    const run = vi.spyOn(api, 'executeRun');
    const unclear = render(<PushToTalk provider={mic('taak melk kopen', 0.4).p} compact />);
    await talk();
    expect(screen.getByRole('textbox', { name: /Wat ik hoorde/ })).toBeInTheDocument();
    expect(command).not.toHaveBeenCalled();
    unclear.unmount();
    render(<PushToTalk provider={mic('taak melk kopen').p} compact />);
    await talk();
    expect(await screen.findByRole('button', { name: 'Uitvoeren' })).toBeInTheDocument();
    expect(run).not.toHaveBeenCalled();
  });

  it('falls back to the free voice when Jarvis may not spend more', async () => {
    locked = false;
    act(() => setJarvis(true));
    vi.spyOn(api, 'command').mockResolvedValue({ run: { id: 'r' } as never, reply: 'Drie taken.', needsConfirmation: false });
    vi.spyOn(api, 'say').mockRejectedValue(new ApiError(428, 'De daglimiet is bereikt.'));
    const { p, free } = mic('welke taken zijn het belangrijkst');
    render(<PushToTalk provider={p} compact />);
    await talk();
    expect(await screen.findByText(/gewone stem.*daglimiet/)).toBeInTheDocument();
    expect(free).toEqual(['Drie taken.']);
  });
});

describe('start screen', () => {
  beforeEach(() => {
    sessionStorage.clear();
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    vi.stubGlobal('AudioContext', FakeContext);
  });
  afterEach(() => act(() => setJarvis(false)));
  const gone = () => waitFor(() => expect(document.querySelector('.intro')).toBeNull(), { timeout: 3000 });

  it('asks if you want to work, opens on your click, and stays away until the app is opened again', async () => {
    const first = render(<Intro />);
    fireEvent.click(screen.getByRole('button', { name: "Let's go to work" }));
    expect(document.documentElement).toHaveClass('intro-opening');
    await gone();
    expect(document.documentElement).not.toHaveClass('intro-opening');
    first.unmount();
    render(<Intro />);
    expect(document.querySelector('.intro')).toBeNull();
  });

  it('sleeps while the browser blocks sound; the click that wakes it does not open the dashboard too', async () => {
    locked = true;
    act(() => setJarvis(true));
    vi.resetModules(); // a fresh sound context, as after opening the app
    const fresh = await import('../src/intro/Intro');
    render(<fresh.Intro />);
    const button = screen.getByRole('button', { name: 'Wake me up' });
    locked = false;
    await act(async () => void fireEvent.pointerDown(button));
    fireEvent.click(await screen.findByRole('button', { name: "Let's go to work" }));
    expect(document.querySelector('.intro')).toHaveAttribute('data-phase', 'awake');
  });

  it('always leaves an open screen on Escape', async () => {
    render(<Intro />);
    fireEvent(document.querySelector('.intro')!, new Event('cancel', { cancelable: true }));
    await gone();
  });
});
