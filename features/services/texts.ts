const many = (n: number, one: string, several: string) => `${n} ${n > 1 ? several : one}`;

/** What a service's work says to the person, in their language. */
export const TEXTS = {
  fr: {
    made: (n: number) => `${many(n, 'nouvelle fiche', 'nouvelles fiches')}.`,
    updated: (n: number) => `${many(n, 'fiche mise à jour', 'fiches mises à jour')}.`,
    asked: (n: number) =>
      `${many(n, 'ligne ressemble', 'lignes ressemblent')} à une fiche déjà là : à toi de dire, dans « À valider ».`,
    done: (name: string) => `C’est fait : ${name}`,
    notDone: (name: string) => `Pas fait : ${name}`,
    stopped: (name: string) => `En pause : ${name}`,
    noCredit:
      'Ton crédit de services est utilisé pour ce mois. Rien de plus n’est compté. Elle reprendra seule le 1er du mois, ou dès que tu en ajoutes dans Réglages › Forfait.',
    atLimit:
      'Elle a atteint la limite que tu lui as donnée pour ce mois. Elle reprendra seule le 1er du mois, ou dès que tu relèves sa limite dans Réglages › Routines.',
    why: 'Rien n’a changé dans tes fiches. La raison est dans Réglages › Routines, où tu peux l’essayer de nouveau.',
  },
  en: {
    made: (n: number) => `${many(n, 'new entry', 'new entries')}.`,
    updated: (n: number) => `${many(n, 'entry updated', 'entries updated')}.`,
    asked: (n: number) =>
      `${many(n, 'row looks', 'rows look')} like an entry that is already there: you decide, in “To approve”.`,
    done: (name: string) => `Done: ${name}`,
    notDone: (name: string) => `Not done: ${name}`,
    stopped: (name: string) => `Paused: ${name}`,
    noCredit:
      'Your services credit is used up for this month. Nothing more is counted. It will resume by itself on the 1st, or as soon as you add some in Settings › Plan.',
    atLimit:
      'It reached the limit you gave it for this month. It will resume by itself on the 1st, or as soon as you raise its limit in Settings › Routines.',
    why: 'Nothing changed in your entries. The reason is in Settings › Routines, where you can try it again.',
  },
} as const;
