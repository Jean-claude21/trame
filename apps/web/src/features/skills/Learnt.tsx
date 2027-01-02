import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { canApply } from '@/shared/data/shapes.ts';
import { call, read } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { euros } from '@/shared/words/credit.ts';
import * as m from '@/paraglide/messages.js';

interface Rule {
  id: string;
  text: string;
  was: string | null;
  about: string;
  shared: boolean;
  active: boolean;
  again: number;
  mine: boolean;
}
interface Measure {
  times: number;
  accepted: number;
  corrected: number;
  again: number;
  cost: number;
  ms: number;
}
type Learned = Record<string, { rules: Rule[]; measure: Measure | null }>;

/** What the person's corrections taught on a skill, and how it goes (spec 108). */
export function Learnt({ skill }: Readonly<{ skill: string }>) {
  const { space, toast, revision } = useConsole();
  const base = `/v1/spaces/${space.id}`;
  const [all, setAll] = useState<Learned | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    read<{ skills: Learned }>(`${base}/learnt`)
      .then((r) => !gone && setAll(r.skills))
      .catch((error: unknown) => !gone && toast(failure(error), { refused: true }));
    return () => {
      gone = true;
    };
  }, [base, toast, revision]);
  if (!all) return null;
  const { rules, measure } = all[skill] ?? { rules: [], measure: null };

  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      setAll((await read<{ skills: Learned }>(`${base}/learnt`)).skills);
      setOpen(null);
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const change = (rule: Rule, to: object) => call('PATCH', `${base}/rules/${rule.id}`, to);
  const form = (rule: Rule | null) => (
    <form
      className="habit-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const text = String(data.get('text') ?? '').trim();
        const about = String(data.get('about') ?? '').trim();
        const shared = data.get('shared') === 'on';
        if (!text) return;
        void act(
          () =>
            rule
              ? change(rule, { text, about })
              : call('POST', `${base}/rules`, { skill, text, about, shared }),
          m.toast_saved(),
        );
      }}
    >
      <label className="field">
        <span>{m.rule_one()}</span>
        <input
          className="finp"
          name="text"
          defaultValue={rule?.text ?? ''}
          maxLength={240}
          required
          placeholder={m.rule_example()}
          autoFocus
          onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}
        />
      </label>
      <label className="field">
        <span>{m.rule_about()}</span>
        <input
          className="finp"
          name="about"
          defaultValue={rule?.about ?? ''}
          maxLength={80}
          placeholder={m.rule_about_hint()}
        />
      </label>
      {!rule && space.members > 1 && canApply(space.role) ? (
        <label className="check">
          <input type="checkbox" name="shared" />
          {m.rule_share()}
        </label>
      ) : null}
      <div className="acts">
        <button className="btn sm pri" type="submit" disabled={busy}>
          {m.save()}
        </button>
        <button className="btn sm ghost" type="button" onClick={() => setOpen(null)}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );

  return (
    <section className="learnt habits">
      <div className="sec-h">
        <h3>{m.learnt_title()}</h3>
        <span className="n">{rules.length}</span>
      </div>
      {rules.length ? (
        <ul>
          {rules.map((r) => (
            <li key={r.id} className={r.active ? undefined : 'off'}>
              {open === r.id ? (
                form(r)
              ) : (
                <>
                  <span>
                    {r.text}
                    <small>
                      {[
                        r.about ? m.rule_only({ about: r.about }) : m.rule_always(),
                        r.shared ? m.rule_shared() : null,
                        r.again ? m.rule_again({ count: r.again }) : null,
                        r.active ? null : m.rule_off(),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  {r.mine ? (
                    <span className="learnt-acts">
                      {r.was && r.was !== r.text ? (
                        <button
                          className="btn sm ghost icon"
                          type="button"
                          disabled={busy}
                          title={m.rule_back({ text: r.was })}
                          aria-label={m.rule_back({ text: r.was })}
                          onClick={() =>
                            void act(() => change(r, { back: true }), m.toast_undone())
                          }
                        >
                          <Icon name="i-undo" />
                        </button>
                      ) : null}
                      <button
                        className="btn sm ghost icon"
                        type="button"
                        title={m.habits_edit({ text: r.text })}
                        aria-label={m.habits_edit({ text: r.text })}
                        onClick={() => setOpen(r.id)}
                      >
                        <Icon name="i-pen" />
                      </button>
                      <button
                        className="btn sm ghost icon"
                        type="button"
                        disabled={busy}
                        title={m.habits_forget({ text: r.text })}
                        aria-label={m.habits_forget({ text: r.text })}
                        onClick={() =>
                          void act(() => call('DELETE', `${base}/rules/${r.id}`), m.rule_gone())
                        }
                      >
                        <Icon name="i-x" />
                      </button>
                      <button
                        className={`sw${r.active ? '' : ' off'}`}
                        type="button"
                        role="switch"
                        aria-checked={r.active}
                        aria-label={m.rule_follow({ text: r.text })}
                        disabled={busy}
                        onClick={() =>
                          void act(() => change(r, { active: !r.active }), m.toast_saved())
                        }
                      />
                    </span>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{m.learnt_none()}</p>
      )}
      {open === 'new' ? (
        form(null)
      ) : (
        <button className="btn sm" type="button" onClick={() => setOpen('new')}>
          <Icon name="i-plus" />
          {m.rule_add()}
        </button>
      )}
      {measure ? (
        <p className="muted learnt-goes">
          {[
            m.learnt_times({ count: measure.times }),
            measure.accepted ? m.learnt_right({ count: measure.accepted }) : null,
            measure.corrected ? m.learnt_wrong({ count: measure.corrected }) : null,
            m.learnt_cost({ amount: euros(measure.cost) }),
            m.learnt_time({ seconds: Math.max(1, Math.round(measure.ms / 1000)) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      ) : null}
    </section>
  );
}
