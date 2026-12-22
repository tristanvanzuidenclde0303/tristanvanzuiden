import { useEffect, useState, type ChangeEvent } from "react";
import type { SkillRegistryInfo, SkillStatus, SkillSummary, SkillTrust } from "@sbos/types";
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Panel,
  RiskBadge,
} from "@sbos/ui";
import type { SectionProps } from "../App";
import { api } from "../api";
import { useAction, useApi } from "../useApi";
import { useHashItem } from "../hashItem";
import { Diff, SectionHeader } from "../components/common";
import { textDiff } from "../textDiff";
import { ShortSkills } from "../shorts/ShortSkills";
import { ClaudeSkills } from "./ClaudeSkills";

const STATUS: Record<
  SkillStatus,
  { label: string; tone: "mint" | "amber" | "neutral" }
> = {
  active: { label: "aan", tone: "mint" },
  proposed: { label: "voorstel, staat uit", tone: "amber" },
  disabled: { label: "uit", tone: "neutral" },
};

const TEMPLATE = (name: string) =>
  JSON.stringify(
    {
      name,
      version: "1.0.0",
      description: "Wat deze skill doet, in één of twee zinnen.",
      instructions: "## Doel\n…\n\n## Werkwijze\n…\n\n## Regels\n- …\n",
      allowedTools: ["memory.search"],
      risk: "low",
      approval: { requireApprovalFor: [], notes: [] },
      inputSchema: {
        type: "object",
        properties: { vraag: { type: "string" } },
        required: ["vraag"],
      },
      outputSchema: {
        type: "object",
        properties: { antwoord: { type: "string" } },
      },
      tests: [
        {
          name: "voorbeeld",
          input: { vraag: "Wat is de status?" },
          expectOutputKeys: ["antwoord"],
        },
      ],
      changelog: "Eerste versie.",
    },
    null,
    2,
  );

const TRUST: Record<SkillTrust, { label: string; tone: 'mint' | 'amber'; hint: string }> = {
  trusted: { label: 'vertrouwd', tone: 'mint', hint: 'Staat in de repository en kwam binnen via een code-review.' },
  proposal: { label: 'voorstel', tone: 'amber', hint: 'Gemaakt in de app. Doet niets tot jij hem activeert.' },
};
const RISK_LABEL: Record<string, string> = { low: 'laag', medium: 'middel', high: 'hoog', critical: 'kritiek' };

export function Skills({ navigate }: SectionProps) {
  const data = useApi(() => api.skills(), []);
  const registry = useApi(() => api.skillRegistry(), [data.updatedAt]);
  const agents = useApi(() => api.agents(), []);
  // Older API or a failed load: the list still works without the extra registry details.
  const regList = Array.isArray(registry.data) ? registry.data : [];
  const agentList = Array.isArray(agents.data) ? agents.data : [];
  const info = new Map(regList.map((r) => [r.name, r]));
  const agentName = new Map(agentList.map((a) => [a.id, a.name]));
  const [q, setQ] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [toolFilter, setToolFilter] = useState('');
  const allTools = [...new Set(data.data?.skills.flatMap((s) => s.allowedTools) ?? [])].sort();
  const visible = data.data?.skills.filter((s) => {
    const r = info.get(s.name);
    const text = `${s.name} ${s.description}`.toLowerCase();
    return (
      (!q.trim() || text.includes(q.trim().toLowerCase())) &&
      (!agentFilter || !!r?.agents.includes(agentFilter as never)) &&
      (!riskFilter || s.risk === riskFilter) &&
      (!statusFilter || s.status === statusFilter) &&
      (!toolFilter || (s.allowedTools as string[]).includes(toolFilter))
    );
  });
  const linked = useHashItem();
  const [openName, setOpenName] = useState<string | undefined>(linked);
  useEffect(() => {
    if (linked) setOpenName(linked);
  }, [linked]);
  const open = data.data?.skills.find((s) => s.name === openName);
  const select = (name: string) => (
    setOpenName(name),
    navigate("skills", name)
  );
  return (
    <div className="stack">
      <SectionHeader
        title="Skills"
        intro="Elke skill is een bestand met een versienummer: vaste tools, risiconiveau, goedkeuringsregels, schema’s en tests. Een nieuwe skill of versie doet niets tot je hem activeert."
      />
      {data.loading && <LoadingState />}
      {data.error && <ErrorState error={data.error} onRetry={data.reload} />}
      {data.data && data.data.problems.length > 0 && (
        <div className="notice" role="alert">
          <b>Deze skillbestanden zijn niet geladen:</b>
          <ul className="mini-list">
            {data.data.problems.map((p) => (
              <li key={p.path}>
                <span className="mono">{p.path}</span>{" "}
                <span className="muted">{p.problems.join("; ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="two-col">
        <div className="stack">
          <Panel
            title={`Skills${data.data ? ` (${visible?.length ?? 0} van ${data.data.skills.length})` : ""}`}
          >
            <div className="skill-filters" role="search" aria-label="Skills zoeken">
              <label className="sr-only" htmlFor="skill-q">Zoeken</label>
              <input id="skill-q" className="ui-input" placeholder="Zoek op naam of doel" value={q} onChange={(e) => setQ(e.target.value)} />
              <select className="ui-select" aria-label="Agent" value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)}>
                <option value="">Alle agents</option>
                {agentList.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <select className="ui-select" aria-label="Risico" value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)}>
                <option value="">Elk risico</option>
                {['low', 'medium', 'high', 'critical'].map((r) => (
                  <option key={r} value={r}>{RISK_LABEL[r]}</option>
                ))}
              </select>
              <select className="ui-select" aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Elke status</option>
                {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((k) => (
                  <option key={k} value={k}>{STATUS[k].label}</option>
                ))}
              </select>
              <select className="ui-select" aria-label="Tool" value={toolFilter} onChange={(e) => setToolFilter(e.target.value)}>
                <option value="">Elke tool</option>
                {allTools.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            {visible?.length === 0 && <p className="muted small">Geen skills die hierbij passen.</p>}
            <ul className="entity-list">
              {visible?.map((s) => (
                <li key={s.name} className="entity-row">
                  <button
                    type="button"
                    className="entity-row__btn"
                    aria-current={open?.name === s.name}
                    onClick={() => select(s.name)}
                  >
                    <span className="entity-row__kind mono">
                      v{s.activeVersion}
                    </span>
                    <span className="entity-row__title">{s.name}</span>
                    <span className="entity-row__meta">
                      <Chip tone={STATUS[s.status].tone}>
                        {STATUS[s.status].label}
                      </Chip>
                      {info.get(s.name) && (
                        <Chip tone={TRUST[info.get(s.name)!.trust].tone} title={TRUST[info.get(s.name)!.trust].hint}>
                          {TRUST[info.get(s.name)!.trust].label}
                        </Chip>
                      )}
                      {s.versions[0].version !== s.activeVersion && (
                        <Chip tone="amber">nieuwere versie</Chip>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <NewSkill onCreated={(s) => (data.reload(), select(s.name))} />
          <ShortSkills />
          <ClaudeSkills />
        </div>
        {open ? (
          <div className="stack">
          {info.get(open.name) && <SkillRequirements info={info.get(open.name)!} agentName={agentName} />}
          <SkillDetail
            key={open.name}
            skill={open}
            onChange={data.reload}
            navigate={navigate}
          />
          </div>
        ) : (
          <Panel title="Skill">
            <EmptyState title="Kies een skill">
              Of maak of importeer er een.
            </EmptyState>
          </Panel>
        )}
      </div>
    </div>
  );
}

function SkillDetail({
  skill,
  onChange,
  navigate,
}: {
  skill: SkillSummary;
  onChange: () => void;
  navigate: SectionProps["navigate"];
}) {
  const [viewing, setViewing] = useState(skill.activeVersion);
  const [compareWith, setCompareWith] = useState<string>();
  const [editing, setEditing] = useState(false);
  const view = useApi(
    () => api.skillVersion(skill.name, viewing),
    [skill.name, viewing],
  );
  const other = useApi(
    () =>
      compareWith
        ? api.skillVersion(skill.name, compareWith)
        : Promise.resolve(undefined),
    [skill.name, compareWith],
  );
  const activate = useAction(api.activateSkill);
  const status = useAction(api.setSkillStatus);
  const remove = useAction(api.deleteSkillVersion);
  const prepare = useAction(api.prepareSkillChange);
  const download = useAction(api.downloadSkill);
  const viewed = skill.versions.find((v) => v.version === viewing);
  const error =
    activate.error ??
    status.error ??
    remove.error ??
    prepare.error ??
    download.error;
  const act = async (p: Promise<unknown>) =>
    (await p) !== undefined && onChange();

  return (
    <Panel
      label={`${skill.name} · actief v${skill.activeVersion}`}
      title={skill.name}
    >
      <div className="stack-s">
        <div className="chips">
          <Chip tone={STATUS[skill.status].tone}>
            {STATUS[skill.status].label}
          </Chip>
          <RiskBadge risk={skill.risk} />
          {skill.allowedTools.map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
        </div>
        <p>{skill.description}</p>
        <div className="row">
          {skill.status === "active" ? (
            <Button
              small
              onClick={() => void act(status.run(skill.name, "disabled"))}
            >
              Uitzetten
            </Button>
          ) : (
            <Button
              small
              variant="approve"
              onClick={() =>
                void act(
                  skill.status === "proposed"
                    ? activate.run(skill.name, skill.activeVersion)
                    : status.run(skill.name, "active"),
                )
              }
            >
              Aanzetten (v{skill.activeVersion})
            </Button>
          )}
          <Button small onClick={() => setEditing(true)} disabled={editing}>
            Nieuwe versie maken
          </Button>
        </div>

        <h3>Versies</h3>
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Versies van deze skill"
        >
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Versie</th>
                <th scope="col">Bron</th>
                <th scope="col">Wat veranderde</th>
                <th scope="col">
                  <span className="sr-only">Acties</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {skill.versions.map((v) => (
                <tr key={v.version} aria-current={v.version === viewing}>
                  <td className="mono">
                    <button
                      type="button"
                      className="link-btn mono"
                      onClick={() => (
                        setViewing(v.version),
                        setCompareWith(undefined)
                      )}
                    >
                      v{v.version}
                    </button>
                    {v.version === skill.activeVersion && (
                      <Chip tone="mint">actief</Chip>
                    )}
                  </td>
                  <td>{v.source === "repo" ? "repository" : "deze app"}</td>
                  <td className="small">{v.changelog || "—"}</td>
                  <td className="row">
                    {v.version !== skill.activeVersion && (
                      <Button
                        small
                        onClick={() =>
                          void act(activate.run(skill.name, v.version))
                        }
                      >
                        Activeren
                      </Button>
                    )}
                    {v.version !== viewing && (
                      <Button small onClick={() => setCompareWith(v.version)}>
                        Vergelijk
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editing && (
          <VersionEditor
            skill={skill}
            baseText={view.data?.text}
            onCancel={() => setEditing(false)}
            onSaved={(version) => (
              setEditing(false),
              setViewing(version),
              onChange()
            )}
          />
        )}

        {view.loading && <LoadingState />}
        {view.error && <ErrorState error={view.error} />}
        {view.data && compareWith && other.data && (
          <>
            <h3>
              Verschil v{compareWith} → v{viewing}
            </h3>
            <Diff diff={textDiff(other.data.text, view.data.text)} />
          </>
        )}
        {view.data && !compareWith && (
          <>
            <h3>Instructies (v{viewing})</h3>
            <pre className="pre">{view.data.file.instructions || "—"}</pre>
            {view.data.file.approval.notes.length > 0 && (
              <ul className="mini-list">
                {view.data.file.approval.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
            <details>
              <summary>Volledig bestand</summary>
              <pre className="pre mono small">{view.data.text}</pre>
            </details>
          </>
        )}
        <div className="row">
          <Button small onClick={() => void download.run(skill.name, viewing)}>
            Download v{viewing}
          </Button>
          {viewed?.source === "local" && (
            <>
              <Button
                small
                onClick={async () => {
                  const change = await prepare.run(skill.name, viewing);
                  if (change) navigate("code", change.id);
                }}
              >
                In de repository zetten (via Code Lab)
              </Button>
              {viewing !== skill.activeVersion ||
              skill.versions.length === 1 ? (
                <Button
                  small
                  variant="danger"
                  onClick={async () =>
                    window.confirm(
                      `Versie ${viewing} van ${skill.name} verwijderen? Dit wist het bestand in de app.`,
                    ) &&
                    (await act(remove.run(skill.name, viewing)),
                    setViewing(skill.activeVersion))
                  }
                >
                  Versie verwijderen
                </Button>
              ) : null}
            </>
          )}
        </div>
        {viewed?.source === "local" && (
          <p className="muted small">
            Deze versie staat alleen in de app. "In de repository zetten"
            bereidt een codewijziging voor; er wordt niets naar GitHub
            geschreven zonder je goedkeuring.
          </p>
        )}
        {error && <ErrorState error={error} />}
      </div>
    </Panel>
  );
}

function VersionEditor({
  skill,
  baseText,
  onCancel,
  onSaved,
}: {
  skill: SkillSummary;
  baseText?: string;
  onCancel: () => void;
  onSaved: (version: string) => void;
}) {
  const [text, setText] = useState<string>();
  const next = useApi(
    () => api.nextSkillVersion(skill.name, "patch"),
    [skill.name],
  );
  const save = useAction(api.saveSkillVersion);
  useEffect(() => {
    if (text === undefined && baseText && next.data) {
      const file = JSON.parse(baseText) as Record<string, unknown>;
      setText(
        JSON.stringify(
          { ...file, version: next.data.version, changelog: "" },
          null,
          2,
        ),
      );
    }
  }, [baseText, next.data, text]);
  return (
    <fieldset className="fieldset">
      <legend>Nieuwe versie van {skill.name}</legend>
      <p className="muted small">
        Pas het bestand aan en verhoog de versie: patch voor tekst, minor voor
        nieuwe mogelijkheden, major als invoer of tools anders worden. Vul
        "changelog" in. De nieuwe versie staat uit tot je hem activeert.
      </p>
      {text === undefined ? (
        <LoadingState />
      ) : (
        <Field label="Skillbestand (JSON)">
          {(id) => (
            <textarea
              id={id}
              className="ui-textarea ui-textarea--tall mono"
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
            />
          )}
        </Field>
      )}
      {baseText && text && (
        <details>
          <summary>Wat verandert er</summary>
          <Diff diff={textDiff(baseText, text)} />
        </details>
      )}
      {save.error && <ErrorState error={save.error} />}
      <div className="row">
        <Button
          variant="primary"
          disabled={!text || save.busy}
          onClick={async () => {
            const saved = await save.run(skill.name, text!);
            if (saved) onSaved(saved.versions[0].version);
          }}
        >
          Versie opslaan (staat uit)
        </Button>
        <Button onClick={onCancel}>Annuleren</Button>
      </div>
    </fieldset>
  );
}

function NewSkill({ onCreated }: { onCreated: (s: SkillSummary) => void }) {
  const [text, setText] = useState("");
  const create = useAction(api.createSkill);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setText(await f.text());
    e.target.value = "";
  };
  return (
    <Panel label="nieuw" title="Skill maken of importeren">
      <div className="stack-s">
        <div className="row">
          <Button small onClick={() => setText(TEMPLATE("mijn-skill"))}>
            Begin met een sjabloon
          </Button>
          <label className="ui-btn ui-btn--small">
            Bestand importeren
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={pick}
            />
          </label>
        </div>
        {text && (
          <>
            <Field label="Skillbestand (JSON)">
              {(id) => (
                <textarea
                  id={id}
                  className="ui-textarea ui-textarea--tall mono"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  spellCheck={false}
                />
              )}
            </Field>
            {create.error && <ErrorState error={create.error} />}
            <Button
              variant="primary"
              disabled={create.busy}
              onClick={async () => {
                const s = await create.run(text);
                if (s) (setText(""), onCreated(s));
              }}
            >
              Opslaan als voorstel (staat uit)
            </Button>
          </>
        )}
        <p className="muted small">
          Een geïmporteerde skill wordt eerst gecontroleerd: geldige versie,
          bestaande tools, goedkeuringsregels voor tools die naar buiten
          schrijven, en tests die bij het schema passen.
        </p>
      </div>
    </Panel>
  );
}

const PROVIDER_NAME: Record<string, string> = { model: 'Taalmodel (Anthropic)', graphify: 'Graphify', github: 'GitHub', video: 'Video', youtube: 'YouTube' };

/** What a skill needs and may do, and who may use it. Shown before you activate anything. */
function SkillRequirements({ info, agentName }: { info: SkillRegistryInfo; agentName: Map<string, string> }) {
  const trust = TRUST[info.trust];
  return (
    <Panel title="Vertrouwen en vereisten">
      <p className="small">
        <Chip tone={trust.tone}>{trust.label}</Chip> {trust.hint} Onbekende code wordt nooit geïnstalleerd: een skill is alleen instructies plus een vaste lijst tools.
      </p>
      <dl className="req-list small">
        <dt>Agents</dt>
        <dd>{info.agents.length ? info.agents.map((a) => agentName.get(a) ?? a).join(', ') : 'Nog geen agent gebruikt deze skill.'}</dd>
        <dt>Koppelingen</dt>
        <dd>{info.requirements.connections.length ? info.requirements.connections.map((c) => PROVIDER_NAME[c] ?? c).join(', ') : 'Geen: werkt lokaal.'}</dd>
        <dt>Bestanden</dt>
        <dd className="mono">{info.requirements.files.join(', ')}</dd>
        <dt>Packages</dt>
        <dd>{info.requirements.packages.length ? info.requirements.packages.join(', ') : 'Geen. Skills bevatten geen code; packages komen alleen via een code-review.'}</dd>
        <dt>Rechten</dt>
        <dd>
          <ul className="plain-list">
            {info.requirements.permissions.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </dd>
      </dl>
    </Panel>
  );
}
