import { describe, expect, it } from 'vitest';
import {
  hueFor,
  initialsOf,
  lookOf,
  namesSomeone,
  offered,
  optionLooks,
  picturesOf,
  unknownNames,
  wornByEntry,
  wornByTitle,
  wornByTopic,
  TOPIC_ICONS,
} from './index.ts';
import PICTURES from './pictures.json' with { type: 'json' };

const choice = (options: string[], more = {}) => ({ kind: 'choice', options, ...more });

describe('What a name wears by itself (spec 136)', () => {
  it('knows its words in French and in English, whatever the accents, the case and the plural', () => {
    const said: [string, string][] = [
      ['Courses', 'cart'], ['Santé', 'pulse'], ['SANTE', 'pulse'], ['Health', 'pulse'],
      ['Notre mariage', 'heart'], ['Voyage à Lisbonne', 'plane'], ['Groceries', 'cart'],
      ['Salle de sport', 'weights'], ['Chez Mamie', 'home'], ['Idées cadeaux', 'bulb'],
    ]; // prettier-ignore
    for (const [name, icon] of said) expect([name, picturesOf(name)[0]]).toEqual([name, icon]);
  });
  it('a group of words wins over one of them, and « list » over nothing', () => {
    expect(picturesOf('Permis de conduire')[0]).toBe('car');
    expect(picturesOf('Liste de courses')[0]).toBe('cart');
    expect(picturesOf('Liste')).toEqual(['list']);
    expect(picturesOf('Zorglub')).toEqual([]);
  });
  it('a person’s choice wins over the words, the words over the AI', () => {
    const ai = { icons: ['box' as const], hue: 45 };
    expect(lookOf('Courses', { courses: ai }).icons).toEqual(['cart']);
    expect(lookOf('Zorglub', { zorglub: ai })).toEqual(ai);
    expect(lookOf('Courses', { courses: { ...ai, own: true } }).icons).toEqual(['box']);
    expect(lookOf('Courses', { id1: { ...ai, own: true } }, 'id1').icons).toEqual(['box']);
  });
  it('offers three, always', () => {
    for (const name of ['Santé', 'Zorglub', 'Voyage mariage'])
      expect(new Set(offered(name)).size).toBe(3);
  });
  it('a new topic takes the colour of its picture, unless another topic wears it', () => {
    expect(hueFor('Santé', [])).toBe(350);
    expect(hueFor('Santé', [350])).not.toBe(350);
    expect(hueFor('Santé', [], 'leaf')).toBe(155);
  });
  it('draws options that sort things, never the steps of a progress', () => {
    expect(Object.keys(optionLooks(choice(['Courses', 'Restaurant', 'Zorglub']))!)).toHaveLength(3);
    expect(optionLooks(choice(['À faire', 'Livraison', 'Fait']))).toBeNull();
    expect(optionLooks(choice(['Haute', 'Moyenne', 'Courses']))).toBeNull();
  });
  it('asks only for names nothing says, once each', () => {
    const space = {
      apps: [{ name: 'Zorglub', icon: null }, { name: 'Truc', icon: 'letter' }, { name: 'Santé', icon: null }],
      types: [{ id: 't', name: 'zorglub ', fields: [choice(['Bidule', 'Courses'])] }],
    }; // prettier-ignore
    const bidule = { name: 'Bidule', among: ['Courses'] };
    expect(unknownNames(space)).toEqual([{ name: 'zorglub ' }, bidule]);
    expect(unknownNames(space, { zorglub: { icons: [], hue: null } })).toEqual([bidule]);
  });
  it('every picture has its words, its colour and three neighbours that exist', () => {
    expect(Object.keys(PICTURES).sort()).toEqual([...TOPIC_ICONS].sort());
    for (const p of Object.values(PICTURES)) {
      expect(p.near.every((n) => (TOPIC_ICONS as readonly string[]).includes(n))).toBe(true);
      expect([p.near.length, p.words.length > 5]).toEqual([3, true]);
    }
  });
});

describe('what an entry and an appointment wear (spec 137)', () => {
  const health = { name: 'Santé', icon: null, hue: 350 };
  it('an entry wears its topic’s, or its list’s without one', () => {
    expect(wornByEntry({ id: 't', name: 'Courses' }, health)).toEqual({ icon: 'pulse', letter: 'S', hue: 350 }); // prettier-ignore
    expect(wornByEntry({ id: 't', name: 'Courses' }, null).icon).toBe('cart');
    expect(wornByTopic({ ...health, icon: 'letter' })).toMatchObject({ icon: undefined, letter: 'S' }); // prettier-ignore
  });
  it('a title takes the colour of the topic that has its picture', () => {
    const topics = [wornByTopic(health)];
    expect(wornByTitle('Dentiste', topics)).toEqual({ icon: 'pulse', hue: 350 });
    expect(wornByTitle('Courses du soir', topics).icon).toBe('cart');
    expect(wornByTitle('Zorglub', topics)).toEqual({});
  });
});

describe('someone in a list (spec 142)', () => {
  it('E2: takes the initials of the words that name', () => {
    const cases = { 'Traiteur Léo': 'TL', 'Salle des Tilleuls': 'ST', 'Studio Plein Jour': 'SP' };
    for (const [name, initials] of Object.entries(cases)) expect(initialsOf(name)).toBe(initials);
    expect(['Élodie', 'le petit café', '12', ''].map(initialsOf)).toEqual(['É', 'LP', '1', '']);
  });
  it('E3: knows a list of people by its name or by how to reach them, and no other', () => {
    const list = (name: string, fields: { kind: string; format?: string }[] = []) => ({
      id: 'x',
      name,
      fields,
    });
    expect(['Invités', 'Prestataires', 'Family'].every((n) => namesSomeone(list(n)))).toBe(true);
    expect(namesSomeone(list('Pistes', [{ kind: 'text', format: 'email' }]))).toBe(true);
    expect(namesSomeone(list('Dépenses', [{ kind: 'text' }]))).toBe(false);
  });
});
