// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.

import { fileContent, type Originals } from '@trame/files';
import { checkLimit, spend, givenFile, tellRun, type AssistantDeps } from '@trame/assistant';
import { machines } from '@trame/adapter-machines';
import { writePass } from '@trame/remote-browser';
import { browse, letGo, startSweep, type BrowserDeps } from '@trame/browser';
import { compute, startRuns, takeFile, type ComputerDeps } from '@trame/computer';
import type { Config, Logger, Vault } from '@trame/platform';

/** What works for a person apart from this server: their browser, and their computer. */
export async function setupMachines({
  config,
  log,
  assistant,
  originals,
  sealing,
}: Readonly<{
  config: Config;
  log: Logger;
  assistant: AssistantDeps | null;
  originals: Originals;
  sealing: (key: string) => Vault;
}>) {
  // The browser held for each person (spec 109): a provider's machines; in development, this computer's Chrome.
  async function browserMachines(): Promise<BrowserDeps['machines'] | null> {
    if (config.TRAME_MACHINES_KEY)
      return machines({
        key: config.TRAME_MACHINES_KEY,
        template: config.TRAME_MACHINES_TEMPLATE,
        region: config.TRAME_MACHINES_REGION,
      });
    if (config.NODE_ENV === 'production') return null;
    const { localChrome, localMachines } = await import('@trame/adapter-local-machines');
    const executable = localChrome();
    return executable
      ? localMachines({ dir: `${config.TRAME_FILES_DIR}/browsers`, executable, local: true })
      : null;
  }
  const held = assistant && config.TRAME_SECRETS_KEY ? await browserMachines() : null;
  const browser: BrowserDeps | null =
    assistant && held && config.TRAME_SECRETS_KEY
      ? {
          db: assistant.db,
          machines: held,
          vault: sealing(config.TRAME_SECRETS_KEY),
          hourly: Math.round(config.TRAME_MACHINES_HOURLY * 1_000_000),
          check: (accountId) => checkLimit(assistant, accountId),
          spend: (accountId, cost) => spend(assistant.db, accountId, cost),
          pass: writePass,
          onError: (error) => log.error('a browser failed', { error }),
        }
      : null;
  if (assistant && browser) {
    assistant.browse = (account, input, who) => browse(browser, account, input, who);
    assistant.letGo = (account, by, waits) => letGo(browser.db, account, by, waits);
    startSweep(browser);
  }

  // The computer of each person (spec 113): apart from their browser, it runs programs and keeps no sign-in.
  async function computerMachines(): Promise<ComputerDeps['machines'] | null> {
    if (config.TRAME_MACHINES_KEY)
      return machines({
        key: config.TRAME_MACHINES_KEY,
        name: 'trame-computer',
        template: config.TRAME_COMPUTER_TEMPLATE,
        region: config.TRAME_MACHINES_REGION,
        disk: 10,
      });
    if (config.NODE_ENV === 'production') return null;
    const { localComputers, localPython } = await import('@trame/adapter-local-machines');
    const python = localPython();
    return python ? localComputers({ dir: `${config.TRAME_FILES_DIR}/computers`, python }) : null;
  }
  const programs = assistant && config.TRAME_SECRETS_KEY ? await computerMachines() : null;
  const computer: ComputerDeps | null =
    assistant && programs && config.TRAME_SECRETS_KEY
      ? {
          db: assistant.db,
          machines: programs,
          vault: sealing(config.TRAME_SECRETS_KEY),
          hourly: Math.round(config.TRAME_MACHINES_HOURLY * 1_000_000),
          publicUrl: config.TRAME_PUBLIC_URL,
          check: (accountId) => checkLimit(assistant, accountId),
          spend: (accountId, cost) => spend(assistant.db, accountId, cost),
          file: async (account, spaceId, id) =>
            givenFile(account, id) ??
            (await fileContent(assistant.db, originals, account, spaceId, id)),
          told: (run, talk, account) => tellRun(assistant, run, talk, account),
          onError: (error) => log.error('a computer failed', { error }),
        }
      : null;
  if (assistant && computer) {
    assistant.computer = {
      run: (account, input, where) => compute(computer, account, input, where),
      file: (account, id) => takeFile(computer, account, id),
    };
    await startRuns(computer);
  }
  return { browser, computer };
}
