import type { AgentDefinition, SkillRegistryInfo, SkillSummary, ToolDescriptor } from '@sbos/types';

/** Requirements, trust and agents per skill, derived from the skill file and the tools it may use. */
export function buildSkillRegistry(skills: SkillSummary[], tools: ToolDescriptor[], agents: AgentDefinition[]): SkillRegistryInfo[] {
  const byName = new Map(tools.map((t) => [t.name, t]));
  return skills.map((s) => {
    const used = s.allowedTools.map((t) => byName.get(t)).filter((t): t is ToolDescriptor => !!t);
    const permissions: string[] = [];
    const reads = used.filter((t) => t.policy === 'auto' && !t.external).length;
    if (reads) permissions.push(`${reads} ${reads === 1 ? 'tool' : 'tools'} die lokaal lezen of een concept maken`);
    for (const t of used.filter((t) => t.external && t.policy === 'auto')) permissions.push(`${t.name}: stuurt tekst naar ${t.requires.join(', ') || 'een externe dienst'}`);
    for (const t of used.filter((t) => t.policy === 'approval')) permissions.push(`${t.name}: alleen na jouw goedkeuring`);
    return {
      name: s.name,
      trust: s.source === 'repo' ? 'trusted' : 'proposal',
      agents: agents.filter((a) => a.skills.includes(s.name)).map((a) => a.id),
      requirements: {
        connections: [...new Set(used.flatMap((t) => t.requires))],
        files: [s.source === 'repo' ? `skills/${s.name}/${s.activeVersion}.skill.json` : `lokaal: ${s.name}/${s.activeVersion}.skill.json`],
        packages: [],
        permissions,
      },
    };
  });
}
