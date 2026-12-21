import type { JobReport, SourceKind } from '@sbos/types';
import { usageLine, when } from './labels';

/** Where a source came from, in plain words: your own memory, Graphify, a model, the web… */
export const SOURCE_KIND: Record<SourceKind, string> = {
  memory: 'eigen memory',
  files: 'je bestanden',
  content: 'Content Studio',
  video: 'Video Studio',
  code: 'code',
  graphify: 'Graphify',
  github: 'GitHub',
  model: 'model',
  text: 'jouw tekst',
  web: 'web',
};

/**
 * Jarvis's final report: what each agent delivered, every source once (with where it came from),
 * what is uncertain or still open, and what it cost.
 */
export function FinalReport({ report, title = 'Eindrapport' }: { report: JobReport; title?: string }) {
  return (
    <section className="final-report" aria-label={title}>
      <header className="final-report__head">
        <h3 className="final-report__title">{title}</h3>
        <time className="small muted" dateTime={report.at}>
          {when(report.at)}
        </time>
      </header>
      <p className="final-report__summary">{report.summary}</p>
      <div className="final-report__grid">
        <div>
          <h4>Gedaan</h4>
          {report.done.length ? (
            <ul className="plain-list small">
              {report.done.map((d) => (
                <li key={d}>✓ {d}</li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Niets afgerond.</p>
          )}
        </div>
        <div>
          <h4>Bronnen</h4>
          {report.sources.length ? (
            <ul className="plain-list small">
              {report.sources.map((s) => (
                <li key={`${s.label}|${s.detail ?? ''}`}>
                  <span className={`origin-chip origin-chip--${s.kind}`}>{SOURCE_KIND[s.kind]}</span> {s.label}
                  {s.detail && <span className="muted"> · {s.detail}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Geen bronnen gebruikt.</p>
          )}
        </div>
        <div>
          <h4>Onzeker of open</h4>
          {report.uncertainties.length ? (
            <ul className="plain-list small">
              {report.uncertainties.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Niets open.</p>
          )}
        </div>
        <div>
          <h4>Kosten</h4>
          <p className="small">{usageLine(report.usage)}</p>
        </div>
      </div>
    </section>
  );
}
