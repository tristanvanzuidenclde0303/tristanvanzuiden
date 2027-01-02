import { Button } from '@sbos/ui';
import { useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api';
import { claimVoice, spokenLanguage } from './jarvis';

/**
 * Reads one text aloud in the calm butler voice (ElevenLabs). It only starts when you click, the costs are shown
 * first, and hearing the same text again is free.
 */
export function JarvisButton({ text, language, label = 'Jarvis-stem', onStart }: { text: string; language?: 'nl' | 'en'; label?: string; onStart?: () => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'playing'>('idle');
  const [error, setError] = useState<string>();
  const made = useRef<{ text: string; url: string }>(undefined);
  const audio = useRef<HTMLAudioElement>(undefined);
  const gone = useRef(false);

  const stop = () => {
    audio.current?.pause();
    audio.current = undefined;
    if (!gone.current) setState('idle');
  };
  const forget = () => {
    if (made.current) URL.revokeObjectURL(made.current.url);
    made.current = undefined;
  };
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      audio.current?.pause();
      forget();
    };
  }, []);
  useEffect(() => {
    if (state !== 'playing') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stop();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  const play = async () => {
    setError(undefined);
    setState('busy');
    try {
      if (made.current?.text !== text) {
        const { audio: b64 } = await api.say(text, language ?? spokenLanguage());
        if (gone.current) return;
        forget();
        made.current = { text, url: URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'audio/wav' })) };
      }
      claimVoice(stop);
      onStart?.();
      const a = new Audio(made.current!.url);
      audio.current = a;
      a.onended = stop;
      setState('playing');
      await a.play();
    } catch (e) {
      stop();
      if (gone.current) return;
      // Saying no to the costs is not an error.
      if (e instanceof ApiError && e.status === 428) return;
      setError((e as { name?: string }).name === 'NotAllowedError' ? 'Je browser hield het geluid tegen. Klik nog een keer: dat kost niets extra.' : e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Button small disabled={state === 'busy'} onClick={() => (state === 'playing' ? stop() : void play())}>
        {state === 'busy' ? 'Jarvis denkt na…' : state === 'playing' ? 'Stop Jarvis' : label}
      </Button>
      {error && (
        <span role="alert" className="small">
          {error}
        </span>
      )}
    </>
  );
}
