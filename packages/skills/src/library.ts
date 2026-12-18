import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SkillFile, SkillSource, SkillStatus, SkillSummary, ToolName } from '@sbos/types';
import { z } from 'zod';
import { checkSkillFile, serializeSkillFile, SKILL_NAME, APPROVAL_TOOLS } from './skillFile';
import { bumpSemver, compareSemver } from './semver';

/** The skills that ship with the app. */
export const REPO_SKILLS_DIR = fileURLToPath(new URL('../../../skills', import.meta.url));

export interface SkillState {
  status: SkillStatus;
  activeVersion: string;
}

/** Where on/off and the chosen version are kept (the app's database). */
export interface SkillStatePort {
  get(name: string): SkillState | undefined;
  set(name: string, state: SkillState): void;
  delete(name: string): void;
}

export class MemorySkillState implements SkillStatePort {
  private readonly map = new Map<string, SkillState>();
  get(name: string) {
    return this.map.get(name);
  }
  set(name: string, state: SkillState) {
    this.map.set(name, state);
  }
  delete(name: string) {
    this.map.delete(name);
  }
}

/** A skill file that is invalid or conflicts with what exists. `status` lets an HTTP layer answer 400. */
export class SkillFileError extends Error {
  readonly status = 400;
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
    this.name = 'SkillFileError';
  }
}

/** Not found (404) or not allowed in the current state (409). */
export class SkillStateError extends Error {
  constructor(
    readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
    this.name = 'SkillStateError';
  }
}

interface LoadedVersion {
  file: SkillFile;
  source: SkillSource;
}

/** What the agent needs to know about a skill: its active version. */
export interface ActiveSkill {
  name: string;
  version: string;
  description: string;
  allowedTools: ToolName[];
  status: SkillStatus;
}

export const skillProposalSchema = z.object({
  name: z.string().regex(SKILL_NAME, 'kebab-case, 3–41 tekens'),
  description: z.string().min(10).max(500),
  allowedTools: z.array(z.string()).min(1),
  risk: z.enum(['low', 'medium', 'high', 'critical']),
  approvalNotes: z.array(z.string()).default([]),
  reason: z.string().min(5).max(1000),
});

/**
 * Skills are files: `<dir>/<name>/<version>.skill.json`. Shipped skills are read
 * from the repository and never written; skills made in the app go to `localDir`.
 * A new skill or version is inert until it is activated.
 */
export class SkillLibrary {
  private versions = new Map<string, LoadedVersion[]>();
  /** Files that could not be loaded, with the reason. Shown in Skills, never silently ignored. */
  readonly loadProblems: { path: string; problems: string[] }[] = [];

  constructor(
    private readonly options: { repoDir?: string; localDir?: string; state?: SkillStatePort } = {},
  ) {
    this.reload();
  }

  private get state(): SkillStatePort {
    return (this.options.state ??= new MemorySkillState());
  }

  reload(): void {
    this.versions = new Map();
    this.loadProblems.length = 0;
    this.readDir(this.options.repoDir ?? REPO_SKILLS_DIR, 'repo');
    if (this.options.localDir) this.readDir(this.options.localDir, 'local');
    for (const list of this.versions.values()) list.sort((a, b) => compareSemver(b.file.version, a.file.version));
  }

  private readDir(dir: string, source: SkillSource): void {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      if (!name.isDirectory()) continue;
      for (const entry of readdirSync(join(dir, name.name))) {
        if (!entry.endsWith('.skill.json')) continue;
        const path = join(dir, name.name, entry);
        const check = checkSkillFile(readFileSync(path, 'utf8'));
        const problems = check.ok ? [] : check.problems;
        if (check.ok && check.file.name !== name.name) problems.push(`naam "${check.file.name}" hoort bij map ${name.name}`);
        if (check.ok && `${check.file.version}.skill.json` !== entry) problems.push(`versie ${check.file.version} past niet bij bestandsnaam ${entry}`);
        if (check.ok && this.versions.get(name.name)?.some((v) => v.file.version === check.file.version)) problems.push(`versie ${check.file.version} bestaat twee keer`);
        if (problems.length || !check.ok) {
          this.loadProblems.push({ path: `${source === 'repo' ? 'skills' : 'lokaal'}/${name.name}/${entry}`, problems });
          continue;
        }
        const list = this.versions.get(name.name) ?? [];
        list.push({ file: check.file, source });
        this.versions.set(name.name, list);
      }
    }
  }

  private stateOf(name: string): SkillState {
    const list = this.versions.get(name)!;
    const saved = this.state.get(name);
    if (saved && list.some((v) => v.file.version === saved.activeVersion)) return saved;
    const repo = list.find((v) => v.source === 'repo');
    // Shipped skills are on by default at their newest shipped version; skills made in the app start as proposals.
    return repo ? { status: saved?.status ?? 'active', activeVersion: repo.file.version } : { status: 'proposed', activeVersion: list[list.length - 1].file.version };
  }

  private active(name: string): LoadedVersion | undefined {
    const list = this.versions.get(name);
    if (!list) return undefined;
    const { activeVersion } = this.stateOf(name);
    return list.find((v) => v.file.version === activeVersion);
  }

  list(): SkillSummary[] {
    return [...this.versions.keys()].sort().map((name) => this.summary(name)!);
  }

  summary(name: string): SkillSummary | undefined {
    const list = this.versions.get(name);
    if (!list) return undefined;
    const state = this.stateOf(name);
    const { file, source } = this.active(name)!;
    return {
      name,
      description: file.description,
      version: file.version,
      allowedTools: file.allowedTools,
      risk: file.risk,
      approval: file.approval,
      inputSchema: file.inputSchema,
      outputSchema: file.outputSchema,
      tests: file.tests,
      status: state.status,
      instructions: file.instructions,
      activeVersion: state.activeVersion,
      source,
      versions: list.map((v) => ({ version: v.file.version, source: v.source, changelog: v.file.changelog })),
    };
  }

  get(name: string): ActiveSkill | undefined {
    const v = this.active(name);
    if (!v) return undefined;
    return { name, version: v.file.version, description: v.file.description, allowedTools: v.file.allowedTools, status: this.stateOf(name).status };
  }

  getVersion(name: string, version: string): { file: SkillFile; source: SkillSource; text: string } | undefined {
    const v = this.versions.get(name)?.find((x) => x.file.version === version);
    return v && { file: v.file, source: v.source, text: serializeSkillFile(v.file) };
  }

  isToolAllowed(name: string, tool: string): boolean {
    const s = this.get(name);
    return !!s && s.status === 'active' && (s.allowedTools as string[]).includes(tool);
  }

  /** Suggested next version number for an edit. */
  nextVersion(name: string, part: 'major' | 'minor' | 'patch' = 'patch'): string {
    const list = this.versions.get(name);
    if (!list) throw new SkillStateError(404, `Skill ${name} bestaat niet.`);
    return bumpSemver(list[0].file.version, part);
  }

  /**
   * Saves a new skill or a new version as a local file. It must be valid and newer than every
   * existing version. It is not used until activated.
   */
  save(raw: unknown, mode: 'new_skill' | 'new_version'): SkillSummary {
    const dir = this.options.localDir;
    if (!dir) throw new Error('Er is geen map om skills in te bewaren.');
    const check = checkSkillFile(raw);
    if (!check.ok) throw new SkillFileError(check.problems);
    const file = check.file;
    const existing = this.versions.get(file.name);
    if (mode === 'new_skill' && existing) throw new SkillFileError([`Skill ${file.name} bestaat al. Maak een nieuwe versie.`]);
    if (mode === 'new_version' && !existing) throw new SkillFileError([`Skill ${file.name} bestaat niet.`]);
    if (existing && compareSemver(file.version, existing[0].file.version) <= 0) throw new SkillFileError([`Versie ${file.version} moet hoger zijn dan ${existing[0].file.version}.`]);
    mkdirSync(join(dir, file.name), { recursive: true });
    writeFileSync(join(dir, file.name, `${file.version}.skill.json`), serializeSkillFile(file), { flag: 'wx' });
    this.reload();
    return this.summary(file.name)!;
  }

  /** Use this version from now on (also turns a proposal on). */
  activate(name: string, version: string): SkillSummary {
    if (!this.getVersion(name, version)) throw new SkillStateError(404, `Versie ${version} van ${name} bestaat niet.`);
    this.state.set(name, { status: 'active', activeVersion: version });
    return this.summary(name)!;
  }

  setStatus(name: string, status: 'active' | 'disabled'): SkillSummary {
    if (!this.versions.has(name)) throw new SkillStateError(404, `Skill ${name} bestaat niet.`);
    this.state.set(name, { ...this.stateOf(name), status });
    return this.summary(name)!;
  }

  /** Removes a version made in the app. Shipped versions and the active version stay. */
  deleteLocal(name: string, version: string): void {
    const v = this.getVersion(name, version);
    if (!v) throw new SkillStateError(404, `Versie ${version} van ${name} bestaat niet.`);
    if (v.source !== 'local') throw new SkillStateError(409, 'Versies uit de repository verwijder je met een codewijziging, niet hier.');
    const list = this.versions.get(name)!;
    if (list.length > 1 && this.stateOf(name).activeVersion === version) throw new SkillStateError(409, 'Dit is de versie die nu gebruikt wordt. Activeer eerst een andere versie.');
    rmSync(join(this.options.localDir!, name, `${version}.skill.json`));
    if (list.length === 1) this.state.delete(name);
    this.reload();
  }

  /** Removes every skill made in the app (part of "delete all my data"). */
  wipeLocal(): void {
    if (this.options.localDir && existsSync(this.options.localDir)) rmSync(this.options.localDir, { recursive: true, force: true });
    for (const name of this.versions.keys()) this.state.delete(name);
    this.reload();
  }

  /** A skill suggested by the agent: saved as an inert local proposal with a minimal valid file. */
  propose(raw: unknown): SkillSummary {
    const p = skillProposalSchema.parse(raw);
    const tools = p.allowedTools as ToolName[];
    return this.save(
      {
        name: p.name,
        version: '0.1.0',
        description: p.description,
        instructions: `## Doel\n${p.description}\n\n## Waarom voorgesteld\n${p.reason}\n`,
        allowedTools: tools,
        risk: p.risk,
        approval: { requireApprovalFor: tools.filter((t) => APPROVAL_TOOLS.includes(t)), notes: p.approvalNotes },
        inputSchema: { type: 'object', properties: {}, additionalProperties: true },
        outputSchema: { type: 'object', properties: {} },
        tests: [{ name: 'leeg voorbeeld', input: {}, expectOutputKeys: [] }],
        changelog: `Voorgesteld: ${p.reason}`,
      },
      'new_skill',
    );
  }
}
