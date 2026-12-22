import { Button } from '@sbos/ui';
import { useEffect, useState } from 'react';
import { setVoiceProviderId } from './index';
import { greet, setJarvis, unlockSound, useJarvis } from './jarvis';

/** Says hello once per time you open the app. */
export function JarvisGreeting() {
  const on = useJarvis();
  useEffect(() => {
    // A missed hello is no reason for an error on your screen.
    if (on) void greet().catch(() => undefined);
  }, [on]);
  return null;
}

/** The talk button before Jarvis is on: says what it does and costs, and asks once. */
export function JarvisSetup() {
  const [open, setOpen] = useState(false);
  const start = () => {
    unlockSound();
    setVoiceProviderId('browser');
    setJarvis(true);
  };
  return (
    <>
      <button type="button" className="ptt__mic ptt__mic--talk" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <MicIcon /> <span>Praat met Jarvis</span>
      </button>
      {open && (
        <section className="jarvis-setup" aria-label="Jarvis aanzetten">
          <b>Jarvis aanzetten?</b>
          <ul className="mini-list small">
            <li>Hij zegt "Hallo boss" als je de app opent en geeft hardop antwoord op je vragen.</li>
            <li>Een antwoord kost ongeveer 1 cent, nooit meer dan 4 cent, en blijft binnen je daglimiet. Daar vraagt hij niet steeds opnieuw om.</li>
            <li>De microfoon staat alleen aan zolang je de knop vasthoudt. Je browser maakt er tekst van via Google (Chrome) of Apple (Safari).</li>
            <li>Je vraag en de titels van je taken gaan naar Claude, het antwoord naar ElevenLabs.</li>
            <li>Iets maken of wijzigen gebeurt pas na jouw klik op "Uitvoeren".</li>
          </ul>
          <div className="row">
            <Button small variant="primary" onClick={start}>
              Akkoord, zet Jarvis aan
            </Button>
            <Button small onClick={() => setOpen(false)}>
              Nu niet
            </Button>
          </div>
        </section>
      )}
    </>
  );
}

export function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
