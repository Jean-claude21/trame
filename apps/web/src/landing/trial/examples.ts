import type { TopicIcon } from '@trame/contracts';
import type { Lang } from '@/landing/texts.ts';

/** A day told from the visitor's own: some days ahead, or the next time this date comes. */
export type Day = { in: number } | { month: number; day: number };
interface Shown {
  name: string;
  kind: 'table' | 'kanban' | 'calendar' | 'chart';
  /** How the collection is read in it, as a saved view says. */
  table?: Record<string, unknown>;
  chart?: Record<string, unknown>;
}
export interface Words {
  name: string;
  collection: string;
  fields: ({ key: string; label: string; kind: string } & Record<string, unknown>)[];
  views: Shown[];
  /** The sentence to touch, and what it writes. */
  say: string;
  values: Record<string, unknown>;
  days?: Record<string, Day>;
  /** How that line reads: its name, what goes with it, what stands at its end. */
  row: string[];
  /** A reminder really set some weeks before a date. */
  remind?: { field: string; weeks: number; label: string; text: string };
}
export interface Example {
  id: string;
  /** What a visitor's words must hold to get it; the last example takes all the rest. */
  words?: RegExp;
  hue: number;
  icon: TopicIcon;
  /** The turning word of the title that goes with it. */
  title: number;
  fr: Words;
  en: Words;
}

export const EXAMPLES: Example[] = [
  {
    id: 'money',
    words: /d[ée]pense|argent|budget|spend|money|expense/i,
    hue: 150,
    icon: 'wallet',
    title: 0,
    fr: {
      name: 'Budget',
      collection: 'Dépenses',
      fields: [
        { key: 'title', label: 'Dépense', kind: 'text' },
        { key: 'amount', label: 'Montant', kind: 'money' },
        { key: 'day', label: 'Date', kind: 'date', default: 'today' },
        {
          key: 'category',
          label: 'Catégorie',
          kind: 'choice',
          options: ['Courses', 'Logement', 'Transport', 'Santé', 'Loisirs', 'Autre'],
          done: null,
        },
      ],
      views: [
        { name: 'Liste', kind: 'table', table: { sort: [{ field: 'day', desc: true }] } },
        {
          name: 'Total du mois',
          kind: 'table',
          table: {
            group: [{ field: 'day', by: 'month', desc: true }],
            summary: { amount: 'sum' },
          },
        },
        {
          name: 'Graphique',
          kind: 'chart',
          chart: {
            form: 'bars',
            measure: { op: 'sum', field: 'amount' },
            by: { field: 'category' },
          },
        },
      ],
      say: 'J’ai dépensé 24 euros au marché.',
      values: { title: 'Marché', amount: '24.00', category: 'Courses' },
      days: { day: { in: 0 } },
      row: ['Marché', 'Courses, aujourd’hui', '24,00 €'],
    },
    en: {
      name: 'Budget',
      collection: 'Expenses',
      fields: [
        { key: 'title', label: 'Expense', kind: 'text' },
        { key: 'amount', label: 'Amount', kind: 'money' },
        { key: 'day', label: 'Date', kind: 'date', default: 'today' },
        {
          key: 'category',
          label: 'Category',
          kind: 'choice',
          options: ['Groceries', 'Housing', 'Transport', 'Health', 'Leisure', 'Other'],
          done: null,
        },
      ],
      views: [
        { name: 'List', kind: 'table', table: { sort: [{ field: 'day', desc: true }] } },
        {
          name: 'Monthly total',
          kind: 'table',
          table: {
            group: [{ field: 'day', by: 'month', desc: true }],
            summary: { amount: 'sum' },
          },
        },
        {
          name: 'Chart',
          kind: 'chart',
          chart: {
            form: 'bars',
            measure: { op: 'sum', field: 'amount' },
            by: { field: 'category' },
          },
        },
      ],
      say: 'I spent 24 euros at the market.',
      values: { title: 'Market', amount: '24.00', category: 'Groceries' },
      days: { day: { in: 0 } },
      row: ['Market', 'Groceries, today', '€24.00'],
    },
  },
  {
    id: 'jobs',
    words: /candidature|emploi|\bjobs?\b|applic/i,
    hue: 250,
    icon: 'briefcase',
    title: 2,
    fr: {
      name: 'Candidatures',
      collection: 'Offres',
      fields: [
        { key: 'title', label: 'Poste', kind: 'text' },
        { key: 'company', label: 'Entreprise', kind: 'text' },
        {
          key: 'state',
          label: 'Étape',
          kind: 'choice',
          options: ['À envoyer', 'Envoyée', 'Entretien', 'Réponse'],
          colors: { 'À envoyer': 'gray', Envoyée: 'blue', Entretien: 'violet', Réponse: 'green' },
          default: 'À envoyer',
          done: null,
        },
        { key: 'sent', label: 'Envoyée le', kind: 'date' },
        { key: 'cv', label: 'CV', kind: 'file' },
      ],
      views: [
        { name: 'Tableau par étape', kind: 'kanban', table: { stage: 'state' } },
        { name: 'Agenda', kind: 'calendar' },
      ],
      say: 'J’ai postulé chez Studio Lune comme graphiste.',
      values: { title: 'Graphiste', company: 'Studio Lune', state: 'Envoyée' },
      days: { sent: { in: 0 } },
      row: ['Graphiste', 'Studio Lune, aujourd’hui', 'Envoyée'],
    },
    en: {
      name: 'Applications',
      collection: 'Openings',
      fields: [
        { key: 'title', label: 'Role', kind: 'text' },
        { key: 'company', label: 'Company', kind: 'text' },
        {
          key: 'state',
          label: 'Stage',
          kind: 'choice',
          options: ['To send', 'Sent', 'Interview', 'Answer'],
          colors: { 'To send': 'gray', Sent: 'blue', Interview: 'violet', Answer: 'green' },
          default: 'To send',
          done: null,
        },
        { key: 'sent', label: 'Sent on', kind: 'date' },
        { key: 'cv', label: 'CV', kind: 'file' },
      ],
      views: [
        { name: 'Board by stage', kind: 'kanban', table: { stage: 'state' } },
        { name: 'Calendar', kind: 'calendar' },
      ],
      say: 'I applied to Studio Lune as a graphic designer.',
      values: { title: 'Graphic designer', company: 'Studio Lune', state: 'Sent' },
      days: { sent: { in: 0 } },
      row: ['Graphic designer', 'Studio Lune, today', 'Sent'],
    },
  },
  {
    id: 'wedding',
    words: /mariage|wedding/i,
    hue: 330,
    icon: 'heart',
    title: 1,
    fr: {
      name: 'Mariage',
      collection: 'Préparatifs',
      fields: [
        { key: 'title', label: 'À faire', kind: 'text' },
        { key: 'day', label: 'Date', kind: 'date', deadline: true },
        { key: 'price', label: 'Prix', kind: 'money' },
        { key: 'done', label: 'Fait', kind: 'checkbox' },
      ],
      views: [
        { name: 'Liste', kind: 'table', table: { sort: [{ field: 'day' }] } },
        { name: 'Agenda', kind: 'calendar' },
        { name: 'Budget', kind: 'table', table: { summary: { price: 'sum' } } },
      ],
      say: 'Réserver la salle pour le 12 janvier, 1 800 euros.',
      values: { title: 'Réserver la salle', price: '1800.00' },
      days: { day: { month: 1, day: 12 } },
      row: ['Réserver la salle', '12 janvier', '1 800 €'],
    },
    en: {
      name: 'Wedding',
      collection: 'Preparations',
      fields: [
        { key: 'title', label: 'To do', kind: 'text' },
        { key: 'day', label: 'Date', kind: 'date', deadline: true },
        { key: 'price', label: 'Price', kind: 'money' },
        { key: 'done', label: 'Done', kind: 'checkbox' },
      ],
      views: [
        { name: 'List', kind: 'table', table: { sort: [{ field: 'day' }] } },
        { name: 'Calendar', kind: 'calendar' },
        { name: 'Budget', kind: 'table', table: { summary: { price: 'sum' } } },
      ],
      say: 'Book the venue for 12 January, 1,800 euros.',
      values: { title: 'Book the venue', price: '1800.00' },
      days: { day: { month: 1, day: 12 } },
      row: ['Book the venue', '12 January', '€1,800'],
    },
  },
  {
    id: 'car',
    words: /voiture|\bcar\b/i,
    hue: 40,
    icon: 'car',
    title: 0,
    fr: {
      name: 'Voiture',
      collection: 'Entretiens',
      fields: [
        { key: 'title', label: 'Entretien', kind: 'text' },
        { key: 'day', label: 'Date', kind: 'date', deadline: true },
        { key: 'price', label: 'Prix', kind: 'money' },
      ],
      views: [
        { name: 'Liste', kind: 'table', table: { sort: [{ field: 'day' }] } },
        { name: 'Agenda', kind: 'calendar' },
      ],
      say: 'Contrôle technique le 20 janvier, rappelle-moi une semaine avant.',
      values: { title: 'Contrôle technique' },
      days: { day: { month: 1, day: 20 } },
      row: ['Contrôle technique', '20 janvier', 'Rappel prévu'],
      remind: { field: 'day', weeks: 1, label: 'Rappel', text: 'Entretien de la voiture' },
    },
    en: {
      name: 'Car',
      collection: 'Maintenance',
      fields: [
        { key: 'title', label: 'Maintenance', kind: 'text' },
        { key: 'day', label: 'Date', kind: 'date', deadline: true },
        { key: 'price', label: 'Price', kind: 'money' },
      ],
      views: [
        { name: 'List', kind: 'table', table: { sort: [{ field: 'day' }] } },
        { name: 'Calendar', kind: 'calendar' },
      ],
      say: 'Roadworthiness test on 20 January, remind me a week before.',
      values: { title: 'Roadworthiness test' },
      days: { day: { month: 1, day: 20 } },
      row: ['Roadworthiness test', '20 January', 'Reminder set'],
      remind: { field: 'day', weeks: 1, label: 'Reminder', text: 'Car maintenance' },
    },
  },
  {
    id: 'other',
    hue: 210,
    icon: 'star',
    title: 0,
    fr: {
      name: 'Mon suivi',
      collection: 'Éléments',
      fields: [
        { key: 'title', label: 'Nom', kind: 'text' },
        { key: 'day', label: 'Date', kind: 'date' },
        {
          key: 'state',
          label: 'État',
          kind: 'choice',
          options: ['À faire', 'En cours', 'Fait'],
          colors: { 'À faire': 'gray', 'En cours': 'blue', Fait: 'green' },
          default: 'À faire',
          done: 'Fait',
        },
        { key: 'notes', label: 'Notes', kind: 'text', long: true },
      ],
      views: [
        { name: 'Liste', kind: 'table' },
        { name: 'Agenda', kind: 'calendar' },
      ],
      say: 'Ajoute un premier élément pour demain.',
      values: { title: 'Premier élément', state: 'À faire' },
      days: { day: { in: 1 } },
      row: ['Premier élément', 'Demain', 'À faire'],
    },
    en: {
      name: 'My tracker',
      collection: 'Items',
      fields: [
        { key: 'title', label: 'Name', kind: 'text' },
        { key: 'day', label: 'Date', kind: 'date' },
        {
          key: 'state',
          label: 'State',
          kind: 'choice',
          options: ['To do', 'In progress', 'Done'],
          colors: { 'To do': 'gray', 'In progress': 'blue', Done: 'green' },
          default: 'To do',
          done: 'Done',
        },
        { key: 'notes', label: 'Notes', kind: 'text', long: true },
      ],
      views: [
        { name: 'List', kind: 'table' },
        { name: 'Calendar', kind: 'calendar' },
      ],
      say: 'Add a first item for tomorrow.',
      values: { title: 'First item', state: 'To do' },
      days: { day: { in: 1 } },
      row: ['First item', 'Tomorrow', 'To do'],
    },
  },
];
export const wordsOf = (id: string, lang: Lang): Words =>
  (EXAMPLES.find((e) => e.id === id) ?? EXAMPLES.at(-1)!)[lang];
