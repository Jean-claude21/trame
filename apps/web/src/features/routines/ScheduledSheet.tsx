import { useState } from 'react';
import { Icon } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { scheduledPrompt, SCHEDULERS } from './scheduled.ts';
import * as m from '@/paraglide/messages.js';

/**
 * « Faire travailler ton IA à heure fixe » (spec 039): Trame runs no AI, the person's own does. The
 * words to paste come first, then the steps of the assistant they use.
 */
export function ScheduledSheet({ skill }: Readonly<{ skill?: string | undefined }>) {
  const { space, structure, toast } = useConsole();
  const close = useClose();
  const [skillId, setSkillId] = useState(skill ?? '');
  const [viewId, setViewId] = useState('');
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState(SCHEDULERS[0]!.id);
  const scheduler = SCHEDULERS.find((s) => s.id === chosen)!;
  const prompt = scheduledPrompt({
    space: space.name,
    view: structure.views.find((v) => v.id === viewId)?.name,
    skill: structure.skills.find((s) => s.id === skillId)?.name,
    text,
  });

  async function copy() {
    await navigator.clipboard.writeText(prompt!).catch(() => null);
    toast(m.copied());
  }

  return (
    <aside className="sheet on" aria-label={m.sched_sheet()}>
      <SheetHead title={m.sched_sheet()} />
      <div className="sh-b">
        <p className="muted">{m.sched_lead()}</p>
        <div className="form" style={{ marginTop: 14 }}>
          {structure.skills.length ? (
            <label className="field">
              <span>{m.sched_skill()}</span>
              <select className="finp" value={skillId} onChange={(e) => setSkillId(e.target.value)}>
                <option value="">{m.sched_none()}</option>
                {structure.skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {structure.views.length ? (
            <label className="field">
              <span>{m.sched_view()}</span>
              <select className="finp" value={viewId} onChange={(e) => setViewId(e.target.value)}>
                <option value="">{m.sched_none()}</option>
                {structure.views.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <small className="muted">{m.sched_view_hint()}</small>
            </label>
          ) : null}
          <label className="field">
            <span>{skillId ? m.sched_text_more() : m.sched_text()}</span>
            <textarea
              className="finp"
              rows={2}
              maxLength={600}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        </div>
        <div className="sh-sec">{m.sched_paste()}</div>
        {prompt ? (
          <div className="ask">
            <span>{prompt}</span>
            <button className="btn sm" type="button" onClick={() => void copy()}>
              <Icon name="i-copy" />
              {m.copy()}
            </button>
          </div>
        ) : (
          <p className="muted">{m.sched_empty()}</p>
        )}
        <div className="sh-sec">{m.sched_where()}</div>
        <div className="seg rseg" role="group" aria-label={m.sched_where()}>
          {SCHEDULERS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={chosen === s.id ? 'on' : ''}
              aria-pressed={chosen === s.id}
              onClick={() => setChosen(s.id)}
            >
              <Icon name={s.icon} />
              {s.name}
            </button>
          ))}
        </div>
        <div className="steps sched-steps">
          {scheduler.steps.map((step, i) => (
            <div key={i}>{step()}</div>
          ))}
          <div>{m.sched_try()}</div>
        </div>
        <p className="muted fnote">{scheduler.note()}</p>
        <div className="acts" style={{ marginTop: 16 }}>
          <a className="btn pri" href={scheduler.url} target="_blank" rel="noreferrer">
            {m.sched_open({ name: scheduler.name })}
          </a>
          <a className="btn ghost" href={scheduler.help} target="_blank" rel="noreferrer">
            {m.sched_help()}
          </a>
          <button className="btn ghost" type="button" onClick={close}>
            {m.close()}
          </button>
        </div>
      </div>
    </aside>
  );
}
