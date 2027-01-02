import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANDING, LANGS } from '@/landing/texts.ts';
import { EXAMPLES } from './examples.ts';
import { dayOf, dropTrial, keepTrial, readTrial, trialOf, trialOps } from './trial.ts';

const app = '0b0f6f6e-1111-4111-8111-111111111111';
const type = '0b0f6f6e-2222-4222-8222-222222222222';
const today = new Date(2026, 11, 30);
const opsOf = (example: string, lang: 'fr' | 'en', tried = true) =>
  trialOps(
    { lang, example, name: 'Essai', tried },
    { app, type, today, timeZone: 'Europe/Paris' },
  ) as { op: string; [k: string]: unknown }[];

describe('the trial without an account (spec 099)', () => {
  it('fills, shows and reminds of fields that are there', () => {
    for (const example of EXAMPLES)
      for (const lang of LANGS) {
        const words = example[lang];
        const keys = words.fields.map((f) => f.key);
        for (const key of [
          ...Object.keys(words.values),
          ...Object.keys(words.days ?? {}),
          ...(words.remind ? [words.remind.field] : []),
        ])
          expect(keys).toContain(key);
        for (const field of words.fields) {
          const value = words.values[field.key];
          if (field.kind === 'choice' && value) expect(field.options).toContain(value);
        }
        expect(words.row).toHaveLength(3);
        expect(LANDING[lang].words[example.title]).toBeTruthy();
      }
  });

  it('has the same places in French and in English', () => {
    for (const { fr, en } of EXAMPLES) {
      expect(en.fields.map((f) => [f.key, f.kind])).toEqual(fr.fields.map((f) => [f.key, f.kind]));
      expect(en.views.map((v) => v.kind)).toEqual(fr.views.map((v) => v.kind));
    }
  });

  it('finds the example of each button, and names the rest with the visitor’s words', () => {
    expect(LANDING.fr.chips.map((chip) => trialOf(chip, 'fr').example)).toEqual([
      'wedding',
      'jobs',
      'money',
    ]);
    expect(LANDING.en.chips.map((chip) => trialOf(chip, 'en').example)).toEqual([
      'wedding',
      'jobs',
      'money',
    ]);
    expect(trialOf('  suivre mes plantes ', 'fr')).toMatchObject({
      example: 'other',
      name: 'Suivre mes plantes',
    });
    expect(trialOf('a'.repeat(200), 'fr').name.length).toBeLessThanOrEqual(40);
  });

  it('writes the line and its reminder only when the sentence was touched', () => {
    expect(opsOf('car', 'fr').map((o) => o.op)).toContain('routine.create');
    const kinds = opsOf('car', 'fr', false).map((o) => o.op);
    expect(kinds).not.toContain('entry.create');
    expect(kinds).not.toContain('routine.create');
  });

  it('tells days from today, and never one that is past', () => {
    expect(dayOf({ in: 2 }, today)).toBe('2027-01-01');
    expect(dayOf({ month: 1, day: 12 }, today)).toBe('2027-01-12');
    expect(dayOf({ month: 12, day: 30 }, today)).toBe('2026-12-30');
  });

  describe('kept in the browser', () => {
    beforeEach(() => {
      const kept = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
        removeItem: (k: string) => void kept.delete(k),
      });
    });
    afterEach(() => vi.unstubAllGlobals());
    const trial = { ...trialOf('Notre mariage', 'fr'), tried: true };

    it('comes back for a day, then is gone', () => {
      keepTrial(trial, 1000);
      expect(readTrial(2000)).toEqual(trial);
      expect(readTrial(1000 + 25 * 3600 * 1000)).toBeNull();
      dropTrial();
      expect(readTrial(2000)).toBeNull();
    });

    it('reads nothing it did not write', () => {
      for (const bad of ['{', '[]', '{"at":1}', '{"at":1,"lang":"fr","example":"x","name":"a"}']) {
        localStorage.setItem('trame.trial', bad);
        expect(readTrial(2)).toBeNull();
      }
    });
  });
});
