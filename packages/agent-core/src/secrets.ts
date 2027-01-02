/**
 * Code Lab never reads secrets. Secret files are refused by path, and secret-looking values in code
 * that is read are replaced before anything is shown, stored, logged or sent to a model.
 */

const SECRET_PATH = [
  /(^|\/)\.env($|\.(?!example$|sample$|template$|dist$)[^/]+$)/i, // .env, .env.local, .env.production (not .env.example)
  /(^|\/)\.envrc$/i,
  /\.(pem|key|p12|pfx|jks|keystore|kdbx|asc|gpg|ppk)$/i,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /(^|\/)\.(npmrc|netrc|pypirc|pgpass|git-credentials|dockercfg)$/i,
  /(^|\/)\.docker\/config\.json$/i,
  /(^|\/)\.aws\/(credentials|config)$/i,
  /(^|\/)\.ssh\//i,
  /(^|\/)(credentials|secrets?|service[-_]?account[^/]*)\.(json|ya?ml|toml|ini|txt)$/i,
  /(^|\/)\.claude\/settings\.local\.json$/i,
  /\.tfstate(\.backup)?$/i,
  /(^|\/)terraform\.tfvars$/i,
];

export const SECRET_PATH_REFUSAL = 'Dit bestand kan geheimen bevatten (zoals sleutels of wachtwoorden). Code Lab leest, toont en wijzigt het nooit.';

export function isSecretPath(path: string): boolean {
  return SECRET_PATH.some((re) => re.test(path.trim()));
}

interface SecretPattern {
  label: string;
  re: RegExp;
}

const SECRET_VALUES: SecretPattern[] = [
  // Written with -{5} so this file itself does not look like it holds a key.
  { label: 'privésleutel', re: /-{5}BEGIN [A-Z ]*PRIVATE KEY-{5}[\s\S]*?(-{5}END [A-Z ]*PRIVATE KEY-{5}|$)/g },
  { label: 'Anthropic-sleutel', re: /\bsk-ant-[A-Za-z0-9_-]{16,}/g },
  { label: 'API-sleutel', re: /\bsk-(proj-)?[A-Za-z0-9_-]{20,}/g },
  { label: 'GitHub-token', re: /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g },
  { label: 'Slack-token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { label: 'AWS-sleutel', re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { label: 'Google-sleutel', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { label: 'Stripe-sleutel', re: /\b(sk|rk)_(live|test)_[0-9A-Za-z]{16,}/g },
  { label: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { label: 'wachtwoord in URL', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]{4,}@/gi },
  // name = "long literal" for names that say secret/token/password/key
  { label: 'geheime waarde', re: /\b([A-Za-z0-9_]*(?:secret|token|password|passwd|api[_-]?key|private[_-]?key|access[_-]?key)[A-Za-z0-9_]*)(["']?\s*[:=]\s*)(["'`])([^"'`\s]{12,})\3/gi },
];

export const SECRET_MASK = '[GEHEIM VERBORGEN]';

/** Replaces secret-looking values. Returns the cleaned text and what kinds were found (never the values). */
export function maskSecrets(text: string): { text: string; found: string[] } {
  const found = new Set<string>();
  let out = text;
  for (const { label, re } of SECRET_VALUES) {
    out = out.replace(re, (...m: string[]) => {
      // A placeholder like "your-api-key-here" or process.env is not a secret.
      const value = label === 'geheime waarde' ? m[4] : m[0];
      if (/^(x+|\*+|\.+|0+)$/i.test(value) || /^(your[-_]|<|\$\{|changeme|example|placeholder|dummy|replace[-_]?me)/i.test(value) || /process\.env|import\.meta\.env/.test(value)) return m[0];
      found.add(label);
      return label === 'geheime waarde' ? `${m[1]}${m[2]}${m[3]}${SECRET_MASK}${m[3]}` : SECRET_MASK;
    });
  }
  return { text: out, found: [...found] };
}

export function findSecrets(text: string): string[] {
  return maskSecrets(text).found;
}
