import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ClaudeSkill } from '@sbos/types';

/** Name and description from the head of a SKILL.md, also when the description is folded over more lines. */
export function skillHead(text: string): { name?: string; description: string } {
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const field = (key: string) =>
    new RegExp(`^${key}:[ \\t]*(?:[>|][+-]?[ \\t]*\\r?\\n)?([\\s\\S]*?)(?=\\r?\\n[\\w-]+:|$(?![\\s\\S]))`, 'm')
      .exec(head)?.[1].replace(/\s+/g, ' ').trim().replace(/^(["'])(.*)\1$/, '$2');
  return { name: field('name') || undefined, description: field('description') ?? '' };
}

/** What is installed for Claude Code on this Mac. Reads names and descriptions only; changes nothing. */
export function claudeSkills(dir = join(homedir(), '.claude')): ClaudeSkill[] {
  const folder = join(dir, 'skills');
  const skills = (existsSync(folder) ? readdirSync(folder) : [])
    .filter((n) => existsSync(join(folder, n, 'SKILL.md')))
    .map((n): ClaudeSkill => {
      const { name, description } = skillHead(readFileSync(join(folder, n, 'SKILL.md'), 'utf8'));
      return { name: name ?? n, description: description.slice(0, 300), kind: 'skill' };
    });
  let plugins: ClaudeSkill[] = [];
  try {
    const { plugins: installed } = JSON.parse(readFileSync(join(dir, 'plugins', 'installed_plugins.json'), 'utf8')) as { plugins: Record<string, { version?: string }[]> };
    plugins = Object.entries(installed).map(([id, [p]]) => ({ name: id.split('@')[0], description: `Pakket met skills van ${id.split('@')[1]}, versie ${p?.version ?? 'onbekend'}`, kind: 'plugin' }));
  } catch {
    // No plugins on this computer, or a newer file format: show the skills alone.
  }
  return [...skills, ...plugins].sort((a, b) => a.name.localeCompare(b.name));
}
