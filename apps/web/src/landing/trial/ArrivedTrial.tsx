import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';
import { dropTrial, readTrial, trialOps } from './trial.ts';

/** The first time the person's own space opens, what they tried before their account is made real. */
export function ArrivedTrial() {
  const { space, submit } = useConsole();
  const navigate = useNavigate();
  useEffect(() => {
    if (space.kind !== 'personal' || space.shared) return;
    const trial = readTrial();
    if (!trial) return;
    // Taken before it is sent: a page opened twice never makes it twice.
    dropTrial();
    const app = crypto.randomUUID();
    const ops = trialOps(trial, {
      app,
      type: crypto.randomUUID(),
      today: new Date(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    void submit({ ops, said: trial.name }, m.trial_arrived()).then((change) => {
      if (change?.state === 'applied')
        void navigate({ to: '/s/$space/app/$app', params: { space: space.id, app } });
    });
  }, [space, submit, navigate]);
  return null;
}
