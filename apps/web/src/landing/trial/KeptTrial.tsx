import { useEffect, useState } from 'react';
import * as m from '@/paraglide/messages.js';
import { wordsOf } from './examples.ts';
import { dropTrial, readTrial, type Trial } from './trial.ts';

/** On the doors: what the visitor tried and is about to keep; they may leave it. */
export function KeptTrial() {
  const [trial, setTrial] = useState<Trial | null>(null);
  // Only this browser knows it: the page the server sends has none.
  useEffect(() => setTrial(readTrial()), []);
  if (!trial) return null;
  const { row } = wordsOf(trial.example, trial.lang);
  return (
    <div className="note kept-trial">
      <span>
        <small>{m.trial_ready()}</small>
        <b>{trial.name}</b>
        {trial.tried ? ` · ${row[0]} · ${row[2]}` : null}
      </span>
      <button
        type="button"
        className="btn sm ghost"
        onClick={() => {
          dropTrial();
          setTrial(null);
        }}
      >
        {m.trial_leave()}
      </button>
    </div>
  );
}
