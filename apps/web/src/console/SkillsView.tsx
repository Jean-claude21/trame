import { useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { baseSkills } from '@trame/contracts';
import { Icon } from '@trame/design';
import { canPropose, type Routine, type Skill } from './api.ts';
import { useConsole } from './context.tsx';
import { LongText, TextEditor } from './TextEditor.tsx';
import { tickLine } from './writing.ts';
import { PageHead } from './Shell.tsx';
import { readSkillFile, skillFile, type SkillText } from './skillFile.ts';
import { routineSentence } from './routines.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

/** Saves `text` as a file on the person's device. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

const fileName = (name: string) =>
  `${
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'skill'
  }.SKILL.md`;

/**
 * Compétences (spec 024): how to do one thing, written once in Markdown. Routines point
 * to them; every assistant reads them through the connector. A SKILL.md comes in and goes out as is.
 */
export function SkillsView({
  selected,
  routines,
}: Readonly<{ selected?: string | undefined; routines: Routine[] }>) {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const skills = structure.skills;
  const [draft, setDraft] = useState<(SkillText & { id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const may = canPropose(space.role);
  // Trame's own, until the space has one of the same name: that one takes its place.
  const shipped = baseSkills(getLocale(), skills);
  const own = skills.find((s) => s.id === selected);
  const base = own ? undefined : shipped.find((s) => s.key === selected);
  const shown = own ?? (draft || base ? undefined : skills[0]);
  const read = base ?? (shown || draft ? undefined : shipped[0]);
  const pick = (id?: string) =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, k: id }) });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    const values = { name: draft.name, description: draft.description, body: draft.body };
    const change = await submit(
      draft.id
        ? { ops: [{ op: 'skill.update', skill: draft.id, values }] }
        : { ops: [{ op: 'skill.create', skill: values }] },
      draft.id ? m.toast_skill_saved() : m.toast_skill_created({ name: draft.name }),
    );
    setBusy(false);
    if (!change) return;
    setDraft(null);
    pick(draft.id ?? change.effects.find((e) => e.kind === 'skill.created')?.id);
  }

  async function remove(skill: Skill) {
    const change = await submit(
      { ops: [{ op: 'skill.delete', skill: skill.id }] },
      m.toast_skill_deleted(),
    );
    if (change) pick(undefined);
  }

  async function bring(file: File) {
    setDraft(readSkillFile(await file.text(), file.name.replace(/(\.skill)?\.md$/i, '')));
  }

  return (
    <>
      <PageHead title={m.skills_title()} sub={m.skills_sub()}>
        {may ? (
          <>
            <input
              ref={input}
              type="file"
              accept=".md,text/markdown,text/plain"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void bring(file);
              }}
            />
            <button className="btn" type="button" onClick={() => input.current?.click()}>
              <Icon name="i-upload" />
              {m.skills_import()}
            </button>
            <button
              className="btn pri"
              type="button"
              onClick={() => {
                setDraft({ name: '', description: '', body: '' });
              }}
            >
              <Icon name="i-plus" />
              {m.skills_new()}
            </button>
          </>
        ) : null}
      </PageHead>
      <div className="skills">
        <div className="blk skills-list">
          <div className="blk-h">
            <h2>{m.skills_title()}</h2>
            <span className="n">{skills.length}</span>
          </div>
          {skills.length ? (
            skills.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`it${!draft && shown?.id === s.id ? ' on' : ''}`}
                onClick={() => {
                  setDraft(null);
                  pick(s.id);
                }}
              >
                <Icon name="i-book" />
                <span className="body">
                  <b>{s.name}</b>
                  {s.description ? <small>{s.description}</small> : null}
                </span>
              </button>
            ))
          ) : (
            <p className="empty">{m.skills_empty()}</p>
          )}
          {shipped.length ? (
            <>
              <div className="blk-h">
                <h2>{m.skills_base()}</h2>
                <span className="n">{shipped.length}</span>
              </div>
              {shipped.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`it${!draft && read?.key === s.key ? ' on' : ''}`}
                  onClick={() => {
                    setDraft(null);
                    pick(s.key);
                  }}
                >
                  <Icon name="i-book" />
                  <span className="body">
                    <b>{s.name}</b>
                    <small>{s.description}</small>
                  </span>
                </button>
              ))}
            </>
          ) : null}
        </div>
        <div className="blk skills-main">
          {draft ? (
            <form className="form skill-form" onSubmit={save}>
              <label className="field">
                <span>{m.skills_name()}</span>
                <input
                  className="finp"
                  required
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label className="field">
                <span>{m.skills_when()}</span>
                <input
                  className="finp"
                  maxLength={400}
                  value={draft.description}
                  placeholder={m.skills_when_hint()}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </label>
              <div className="field">
                <span>{m.skills_body()}</span>
                <TextEditor
                  tall
                  label={m.skills_body()}
                  value={draft.body}
                  placeholder={m.skills_body_hint()}
                  onChange={(body) => setDraft({ ...draft, body })}
                />
              </div>
              <div className="acts">
                <button className="btn pri" type="submit" disabled={busy || !draft.name.trim()}>
                  <Icon name="i-check" />
                  {m.save()}
                </button>
                <button className="btn ghost" type="button" onClick={() => setDraft(null)}>
                  {m.cancel()}
                </button>
              </div>
            </form>
          ) : shown ? (
            <article className="skill">
              <div className="blk-h">
                <Icon name="i-book" />
                <h2>{shown.name}</h2>
                <span className="sp" />
                <button
                  className="btn sm ghost"
                  type="button"
                  title={m.skills_export()}
                  onClick={() => download(fileName(shown.name), skillFile(shown))}
                >
                  <Icon name="i-down" />
                  {m.skills_export_short()}
                </button>
                {may ? (
                  <>
                    <button
                      className="btn sm"
                      type="button"
                      onClick={() => {
                        setDraft({ ...shown });
                      }}
                    >
                      <Icon name="i-pen" />
                      {m.skills_edit()}
                    </button>
                    <button
                      className="btn sm ghost"
                      type="button"
                      aria-label={m.skills_delete()}
                      title={m.skills_delete()}
                      onClick={() => void remove(shown)}
                    >
                      <Icon name="i-x" />
                    </button>
                  </>
                ) : null}
              </div>
              {shown.description ? <p className="skill-when">{shown.description}</p> : null}
              <div className="skill-read">
                {shown.body.trim() ? (
                  <LongText
                    text={shown.body}
                    onTick={
                      may
                        ? (line) =>
                            void submit(
                              {
                                ops: [
                                  {
                                    op: 'skill.update',
                                    skill: shown.id,
                                    values: { body: tickLine(shown.body, line) },
                                  },
                                ],
                              },
                              m.toast_skill_saved(),
                            )
                        : undefined
                    }
                  />
                ) : (
                  <p className="muted">{m.skills_body_empty()}</p>
                )}
              </div>
              <UsedBy skill={shown.id} routines={routines} />
              <p className="skill-use muted">{m.skills_use()}</p>
            </article>
          ) : read ? (
            <article className="skill">
              <div className="blk-h">
                <Icon name="i-book" />
                <h2>{read.name}</h2>
                <span className="sp" />
                {may ? (
                  <button
                    className="btn sm"
                    type="button"
                    onClick={() =>
                      setDraft({ name: read.name, description: read.description, body: read.body })
                    }
                  >
                    <Icon name="i-pen" />
                    {m.skills_adapt()}
                  </button>
                ) : null}
              </div>
              <p className="skill-when">{read.description}</p>
              <div className="skill-read">
                <LongText text={read.body} />
              </div>
              <p className="skill-use muted">{m.skills_base_text()}</p>
            </article>
          ) : (
            <div className="empty big">
              <Icon name="i-book" />
              <b>{m.skills_none_title()}</b>
              <p>{m.skills_none_text()}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * Who follows the skill (audit 028): each routine that runs it, said as its sentence; a skill nobody follows says it is read only on demand.
 */
function UsedBy({ skill, routines }: Readonly<{ skill: string; routines: Routine[] }>) {
  const { space, structure } = useConsole();
  const using = routines.filter((r) => r.what.kind === 'skill' && r.what.skill === skill);
  return (
    <section className="used-by">
      <div className="sec-h">
        <h3>{m.skill_used_by()}</h3>
        <span className="n">{using.length}</span>
      </div>
      {using.length ? (
        <ul>
          {using.map((r) => (
            <li key={r.id}>
              <Link
                to="/s/$space/settings"
                params={{ space: space.id }}
                search={{ tab: 'routines' }}
              >
                <Icon name="i-repeat" />
                {routineSentence(r, structure)}
              </Link>
              {r.paused ? <small className="muted"> · {m.assistant_paused()}</small> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{m.skill_used_by_none()}</p>
      )}
      <Link
        className="btn sm"
        to="."
        search={(prev: Record<string, unknown>) => ({ ...prev, add: `scheduled:${skill}` })}
      >
        <Icon name="i-repeat" />
        {m.sched_open_guide()}
      </Link>
    </section>
  );
}
