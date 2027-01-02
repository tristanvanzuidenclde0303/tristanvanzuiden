import { useEffect, useState } from "react";
import type { ConnectionState, ProviderKind } from "@sbos/types";
import type { SectionProps } from "../App";
import { SectionHeader } from "../components/common";

/** How honest a part is: it works, it only shows demo data, it needs a connection, or it is not built yet. */
export type StepState = "works" | "demo" | "needs" | "missing";

export interface FacelessPart {
  label: string;
  state: StepState;
  note?: string;
  /** When a provider is missing: which kind of service would make this work. Nothing is installed for you. */
  provider?: string;
}

export interface FacelessStep {
  id: string;
  label: string;
  /** What happens in this step, in a few words. */
  what: string;
  parts: FacelessPart[];
  /** Where you do it. */
  href: string;
  where: string;
}

export interface FacelessConn {
  states: Partial<Record<ProviderKind, ConnectionState>>;
  /** Which video provider is set up: ffmpeg (local editing), http (an external video service) or mock. */
  videoId?: string;
  /** Only a Google sign-in with the upload permission can upload; an API key reads numbers only. */
  canUpload?: boolean;
}

/** A real connection works; a demo one only shows example data. */
const state = (s: ConnectionState | undefined): StepState =>
  s === "connected" ? "works" : s === "demo" ? "demo" : "needs";

const PROVIDERS = {
  voice:
    "een stemdienst (text-to-speech), bijvoorbeeld ElevenLabs of OpenAI TTS: betaald, per minuut audio",
  images:
    "een beelddienst, bijvoorbeeld OpenAI Images, Stability AI of Ideogram: betaald, per afbeelding",
  stock:
    "een stockbibliotheek met licentie-API, bijvoorbeeld Pexels (gratis) of Storyblocks (betaald)",
  aiVideo:
    "een AI-videodienst via de HTTP-videokoppeling, bijvoorbeeld Runway, Luma of Pika: betaald, per clip",
};

/**
 * The faceless channel pipeline, from channel profile to ready to publish, built only from what the app really
 * has. A part that needs a provider says which kind; a part that does not exist yet says that too. Nothing is published.
 */
export function facelessSteps(conn: FacelessConn): FacelessStep[] {
  const model = state(conn.states.model);
  const video = state(conn.states.video);
  const yt = state(conn.states.youtube);
  const upload: StepState = yt === "works" && !conn.canUpload ? "needs" : yt;
  // FFmpeg edits video on this computer; only an external video service can generate AI clips
  const aiVideo: StepState =
    video === "demo"
      ? "demo"
      : video === "works" && conn.videoId === "http"
        ? "works"
        : "needs";
  return [
    {
      id: "profile",
      label: "Channel Profile",
      what: "Wie je kanaal is: niche, toon en doelgroep.",
      href: "#/youtube/strategy",
      where: "YouTube · Kanaalstrategie",
      parts: [
        { label: "Niche, toon en doelgroep", state: "works" },
        {
          label: "Kanaalstatistieken",
          state: yt,
          note: yt === "needs" ? "YouTube is niet geconfigureerd" : undefined,
          provider:
            yt === "needs"
              ? "de officiële YouTube-koppeling (gratis): YOUTUBE_API_KEY en YOUTUBE_CHANNEL_ID"
              : undefined,
        },
      ],
    },
    {
      id: "research",
      label: "Research",
      what: "Trends en bronnen zoeken en samenvatten.",
      href: "#/research",
      where: "Research",
      parts: [
        {
          label: "Trends en onderzoek met bronnen",
          state: model,
          note: "webzoeken alleen na goedkeuring",
        },
      ],
    },
    {
      id: "idea",
      label: "Idea",
      what: "Onderwerpen en invalshoeken kiezen.",
      href: "#/youtube/topics",
      where: "YouTube · Idea Engine",
      parts: [{ label: "Onderwerpen en series", state: "works" }],
    },
    {
      id: "script",
      label: "Script",
      what: "Hook, script, scènes en shotlist.",
      href: "#/youtube/factory",
      where: "YouTube · Shorts Factory",
      parts: [
        { label: "Hooks in de eerste 2 seconden", state: model },
        { label: "AI-scripts", state: model },
        { label: "Scènes en shotlist", state: model },
      ],
    },
    {
      id: "voice",
      label: "Voice",
      what: "De gesproken tekst.",
      href: "#/youtube/factory",
      where: "YouTube · Shorts Factory",
      parts: [
        { label: "Voice-over-tekst", state: model },
        {
          label: "Stem als audio",
          state: "missing",
          provider: PROVIDERS.voice,
        },
      ],
    },
    {
      id: "visuals",
      label: "Visuals",
      what: "Beeld bij het script.",
      href: "#/assets",
      where: "Asset Library · Video Studio",
      parts: [
        { label: "Eigen beelden en bestaande video’s", state: "works" },
        {
          label: "AI-videoclips",
          state: aiVideo,
          note:
            aiVideo === "needs" && video === "works"
              ? "FFmpeg bewerkt alleen, het maakt geen AI-beelden"
              : undefined,
          provider: aiVideo === "needs" ? PROVIDERS.aiVideo : undefined,
        },
        {
          label: "AI-afbeeldingen",
          state: "missing",
          provider: PROVIDERS.images,
        },
        {
          label: "Gelicentieerde stockbeelden",
          state: "missing",
          provider: PROVIDERS.stock,
        },
      ],
    },
    {
      id: "edit",
      label: "Edit",
      what: "Knippen, 9:16, captions en ondertitels.",
      href: "#/video",
      where: "Video Studio",
      parts: [
        { label: "Trimmen, clips en crop naar 9:16", state: video },
        { label: "Captions en ondertiteling", state: video },
        { label: "Thumbnails", state: video },
      ],
    },
    {
      id: "review",
      label: "Review",
      what: "Jij keurt alles goed of af.",
      href: "#/approvals",
      where: "Approval Center",
      parts: [{ label: "Goedkeuring per stap", state: "works" }],
    },
    {
      id: "export",
      label: "Export",
      what: "Renderen en downloaden.",
      href: "#/video",
      where: "Video Studio",
      parts: [
        {
          label: "Render met FFmpeg, export en download",
          state: video,
          note: "render start pas na jouw goedkeuring",
        },
      ],
    },
    {
      id: "ready",
      label: "Ready to Publish",
      what: "Titel, beschrijving en hashtags klaar.",
      href: "#/youtube/approval",
      where: "YouTube · Goedkeuring",
      parts: [
        { label: "Titels, beschrijvingen en hashtags", state: model },
        {
          label: "Publiceren",
          state: upload,
          note: "nooit automatisch: alleen na jouw goedkeuring, als privévideo",
          provider:
            upload === "needs"
              ? "aanmelden met Google met uploadtoestemming (gratis): YOUTUBE_OAUTH_CLIENT_ID en YOUTUBE_OAUTH_CLIENT_SECRET"
              : undefined,
        },
      ],
    },
  ];
}

/** One colour per step: emerald when every part works, amber when something needs a connection, cyan for demo, grey when nothing exists yet. */
export function stepState(s: FacelessStep): StepState {
  const all = s.parts.map((p) => p.state);
  if (all.every((x) => x === "works")) return "works";
  if (all.every((x) => x === "missing")) return "missing";
  return all.includes("demo") && !all.includes("needs") ? "demo" : "needs";
}

const STATE_LABEL: Record<StepState, string> = {
  works: "werkt",
  demo: "demo",
  needs: "koppeling nodig",
  missing: "nog niet gebouwd",
};
const STEP_KEY = "sbos:faceless-step";
const DONE_KEY = "sbos:faceless-done";

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Faceless Studio: one wizard with a progress bar; each step shows only what it needs and is honest about it. */
export function FacelessStudio({ status }: SectionProps) {
  const providers = status.data?.providers ?? [];
  const steps = facelessSteps({
    states: Object.fromEntries(providers.map((p) => [p.provider, p.state])),
    videoId: providers.find((p) => p.provider === "video")?.id,
    canUpload:
      providers.find((p) => p.provider === "youtube")?.meta?.canUpload === true,
  });
  const [at, setAt] = useState(() =>
    Math.min(
      steps.length - 1,
      Math.max(0, Number(load<number>(STEP_KEY, 0)) || 0),
    ),
  );
  const [done, setDone] = useState<string[]>(() => {
    const d = load<unknown>(DONE_KEY, []);
    return Array.isArray(d)
      ? d.filter((x): x is string => typeof x === "string")
      : [];
  });
  useEffect(() => {
    try {
      localStorage.setItem(STEP_KEY, JSON.stringify(at));
      localStorage.setItem(DONE_KEY, JSON.stringify(done));
    } catch {
      /* private browsing: the wizard still works, it just forgets */
    }
  }, [at, done]);
  const step = steps[at];
  const isDone = done.includes(step.id);
  const pct = Math.round((done.length / steps.length) * 100);
  const missing = step.parts.filter((p) => p.provider);

  return (
    <div className="stack">
      <SectionHeader
        title="Faceless Studio"
        intro="Van kanaalprofiel tot klaar om te publiceren. Er wordt nooit automatisch gepubliceerd; alles gaat via het Approval Center."
      />

      <div className="fl-progress">
        <div className="fl-progress__top">
          <span>
            Stap {at + 1} van {steps.length}
          </span>
          <span className="muted">{done.length} klaar</span>
        </div>
        <div
          className="fl-progress__bar"
          role="progressbar"
          aria-label="Voortgang"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <span style={{ width: `${pct}%` }} />
        </div>
        <ol className="fl-steps" aria-label="Pipeline">
          {steps.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                className={`fl-step fl-step--${stepState(s)} ${i === at ? "is-current" : ""} ${done.includes(s.id) ? "is-done" : ""}`}
                aria-current={i === at ? "step" : undefined}
                onClick={() => setAt(i)}
              >
                <span className="fl-step__num" aria-hidden="true">
                  {done.includes(s.id) ? "✓" : i + 1}
                </span>
                <span className="fl-step__label">{s.label}</span>
                <span className="sr-only">
                  {done.includes(s.id) ? ", klaar" : ""},{" "}
                  {STATE_LABEL[stepState(s)]}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <section
        className={`fl-card fl-card--${stepState(step)}`}
        aria-labelledby="fl-title"
      >
        <h2 id="fl-title" className="fl-card__title">
          {step.label}
        </h2>
        <p className="fl-card__what">{step.what}</p>
        <ul className="faceless__parts">
          {step.parts.map((p) => (
            <li key={p.label} className={`faceless__part is-${p.state}`}>
              <span className="faceless__dot" aria-hidden="true" />
              <span>
                {p.label}{" "}
                <span className="faceless__state">
                  · {STATE_LABEL[p.state]}
                </span>
                {p.note && <span className="faceless__note"> ({p.note})</span>}
              </span>
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <div className="fl-needs">
            <h3 className="fl-needs__title">Koppeling nodig</h3>
            <ul>
              {missing.map((p) => (
                <li key={p.label}>
                  <strong>{p.label}:</strong> {p.provider}.
                </li>
              ))}
            </ul>
            <p className="small muted">
              De app verzint hier geen output en zet geen betaalde dienst aan.
              Een koppeling kies en betaal je zelf.
            </p>
          </div>
        )}
        <div className="fl-card__actions">
          <a
            className="ui-btn ui-btn--primary"
            href={step.href}
            aria-label={`${step.label}: naar ${step.where}`}
          >
            Naar {step.where}
          </a>
          <button
            type="button"
            className="ui-btn"
            aria-pressed={isDone}
            onClick={() =>
              setDone(
                isDone ? done.filter((d) => d !== step.id) : [...done, step.id],
              )
            }
          >
            {isDone ? "Niet meer klaar" : "Markeer als klaar"}
          </button>
          <span className="fl-card__nav">
            <button
              type="button"
              className="ui-btn"
              disabled={at === 0}
              onClick={() => setAt(at - 1)}
            >
              Vorige
            </button>
            <button
              type="button"
              className="ui-btn"
              disabled={at === steps.length - 1}
              onClick={() => setAt(at + 1)}
            >
              Volgende
            </button>
          </span>
        </div>
      </section>
    </div>
  );
}
