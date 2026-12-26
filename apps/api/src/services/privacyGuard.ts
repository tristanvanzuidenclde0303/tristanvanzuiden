import type { ScreenBox, ScreenLine, SensitiveFinding, SensitiveKind } from '@sbos/types';

/** The sum check every real card number passes. */
function luhn(digits: string): boolean {
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

const RULES: [SensitiveKind, (text: string) => boolean][] = [
  ['key', (t) => /\b(sk|pk|rk)[-_][A-Za-z0-9_-]{12,}|AIza[\w-]{20,}|gh[pousr]_\w{16,}|github_pat_\w+|AKIA[A-Z0-9]{12,}|xox[abp]-[\w-]{8,}|\beyJ[\w-]{12,}|GOCSPX|Bearer\s+\S{12,}|PRIVATE KEY/.test(t)],
  // A long run of letters and digits without spaces is almost never something you want to send.
  ['key', (t) => (t.match(/[A-Za-z0-9_-]{28,}/g) ?? []).some((w) => /\d/.test(w) && /[A-Za-z]/.test(w))],
  ['email', (t) => /[\w.+-]+\s?@\s?[\w-]+\.\w{2,}/.test(t)],
  ['iban', (t) => /\b[A-Z]{2}\d{2}\s?[A-Z]{4}(\s?\d){10}\b|\b[A-Z]{2}\d{2}(\s?[A-Z0-9]{4}){3,7}\b/.test(t)],
  ['card', (t) => (t.match(/\b\d(?:[ -]?\d){12,18}\b/g) ?? []).some((n) => luhn(n.replace(/\D/g, '')))],
  ['phone', (t) => /(?:\+\d{2}|\b00\d{2})[\s-]?\(?0?\)?(?:[\s-]?\d){8,10}\b|\b0[1-9](?:[\s-]?\d){8}\b/.test(t)],
  ['account', (t) => /\b(DEMO|SIM|LFE|LFF|LTE|APEX|TOPSTEP|PA)[A-Z-]*\d{4,}\b/i.test(t)],
];
/** A label with its value behind it, below it, or to the right of it. */
const LABELS: [SensitiveKind, RegExp][] = [
  ['password', /\b(wachtwoord|password|passwd|passcode|pincode|wachtzin|passphrase)\b/i],
  ['key', /\b(api[\s_-]?(key|sleutel)|secret|access[\s_-]?token|client[\s_-]?secret|token)\b\s*[:=]/i],
  ['account', /\b(account|rekening|acct)[\s-]?(nr|nummer|number|no|id|#)\b/i],
];
const MESSAGES = /\b(whatsapp|imessage|telegram|messenger|signal|gmail|outlook|postvak in|inbox|direct messages|berichten)\b/i;

const pad = (b: ScreenBox): ScreenBox => {
  const p = b.h * 0.35;
  const x = Math.max(0, b.x - p);
  const y = Math.max(0, b.y - p);
  return { x, y, w: Math.min(1 - x, b.w + 2 * p), h: Math.min(1 - y, b.h + 2 * p) };
};

/**
 * Looks for things that should not leave this computer, in text macOS read. It covers whole lines, so nothing of the
 * value stays visible. It can miss something that is hard to read: that is why you always see the picture first.
 */
export function findSensitive(lines: ScreenLine[]): SensitiveFinding[] {
  const found = new Map<SensitiveKind, ScreenBox[]>();
  const add = (kind: SensitiveKind, line: ScreenBox) => found.set(kind, [...(found.get(kind) ?? []), pad(line)]);
  for (const l of lines) {
    for (const [kind, hit] of RULES) if (hit(l.text)) add(kind, l);
    for (const [kind, label] of LABELS) {
      if (!label.test(l.text)) continue;
      add(kind, l);
      for (const o of lines) {
        const right = Math.abs(o.y - l.y) < l.h && o.x > l.x && o.x - (l.x + l.w) < 0.25;
        const below = o.y > l.y && o.y - (l.y + l.h) < l.h * 2 && o.x < l.x + l.w && o.x + o.w > l.x;
        if (o !== l && (right || below)) add(kind, o);
      }
    }
  }
  const out: SensitiveFinding[] = [...found].map(([kind, boxes]) => ({ kind, boxes }));
  if (lines.some((l) => l.text.length < 60 && MESSAGES.test(l.text))) out.push({ kind: 'message', boxes: [] });
  return out;
}
