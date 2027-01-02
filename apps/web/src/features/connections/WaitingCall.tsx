import { useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { useConsole, failure } from '@/shared/data/context.tsx';
import { type ToolCall, doorText, toolLogo, CALL_VIA, inputLines } from '@/shared/data/tools.ts';
import { actionTitle } from '@/features/services/index.ts';
import * as m from '@/paraglide/messages.js';

/** One call that waits for the person's word: what will be sent, then yes, always or no. */
export function WaitingCall({
  waiting,
  onDecided,
}: Readonly<{ waiting: ToolCall; onDecided: (state: string, text: string) => void }>) {
  const { toast } = useConsole();
  const [busy, setBusy] = useState(false);
  async function decide(accept: boolean, always = false) {
    setBusy(true);
    try {
      const r = await call<{ state: string; text?: string }>(
        'POST',
        `/v1/me/tool-calls/${waiting.id}/decide`,
        { accept, always },
      );
      toast(
        r.state === 'refused'
          ? m.toast_call_refused()
          : r.state === 'done'
            ? m.toast_call_done()
            : m.toast_call_failed({ reason: doorText((r.text ?? '').slice(0, 160)) }),
        r.state === 'failed' ? { refused: true } : {},
      );
      onDecided(r.state, r.text ?? '');
    } catch (error) {
      toast(failure(error), { refused: true });
      onDecided('gone', '');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="dc">
      <span className="av">
        <Icon name={toolLogo(waiting.preset)} />
      </span>
      <div className="body">
        <b>
          {m.tool_asks({
            tool: waiting.tool,
            action: actionTitle(undefined, { name: waiting.action, title: waiting.action }),
          })}
        </b>
        <small>
          {CALL_VIA[waiting.via]()}
          {waiting.why ? ` · « ${waiting.why} »` : ''}
        </small>
        <details className="tw">
          <summary>{m.tool_what_goes()}</summary>
          <dl>
            {inputLines(waiting.input).map(({ key, value }) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
      <div className="acts">
        <button
          className="btn sm pri"
          type="button"
          disabled={busy}
          onClick={() => void decide(true)}
        >
          {m.accept()}
        </button>
        <button
          className="btn sm"
          type="button"
          disabled={busy}
          onClick={() => void decide(true, true)}
        >
          {m.tool_always()}
        </button>
        <button
          className="btn sm ghost"
          type="button"
          disabled={busy}
          onClick={() => void decide(false)}
        >
          {m.refuse()}
        </button>
      </div>
    </div>
  );
}
