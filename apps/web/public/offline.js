// The page to write on when Trame cannot be reached (spec 075). It shows no content of anyone: only how
// many notes of the last person signed in wait here.
(async () => {
  const fr = /trame_locale=en/.test(document.cookie)
    ? false
    : /trame_locale=fr/.test(document.cookie) || navigator.language.startsWith('fr');
  const words = fr
    ? {
        title: 'Pas de réseau',
        lead: 'Écris ta note : elle reste sur cet appareil et part dans Trame dès que le réseau revient.',
        nobody: 'Trame s’ouvrira dès que le réseau revient.',
        write: 'Ta note',
        keep: 'Garder',
        again: 'Réessayer',
        waits: (n) => (n === 1 ? 'Gardé. 1 note à envoyer.' : `Gardé. ${n} notes à envoyer.`),
      }
    : {
        title: 'No connection',
        lead: 'Write your note: it stays on this device and goes to Trame once you are back online.',
        nobody: 'Trame will open once you are back online.',
        write: 'Your note',
        keep: 'Keep',
        again: 'Try again',
        waits: (n) => (n === 1 ? 'Kept. 1 note to send.' : `Kept. ${n} notes to send.`),
      };
  const at = (id) => document.getElementById(id);
  const theme = /trame_theme=(light|dark)/.exec(document.cookie);
  if (theme) document.documentElement.dataset.theme = theme[1];
  document.documentElement.lang = fr ? 'fr' : 'en';
  at('title').textContent = words.title;
  at('keep').textContent = words.keep;
  at('again').textContent = words.again;
  at('text').placeholder = words.write;
  at('text').setAttribute('aria-label', words.write);
  at('again').onclick = () => location.reload();
  const text = at('text');
  // Words not kept yet are not lost by the network coming back.
  addEventListener('online', () => text.value.trim() || location.reload());

  const here = await trameOutbox.here().catch(() => null);
  at('lead').textContent = here ? words.lead : words.nobody;
  if (!here) return;
  at('form').hidden = false;
  at('keep').hidden = false;
  const count = async () => {
    const all = await trameOutbox.all(here.account);
    at('said').textContent = all.length ? words.waits(all.length) : '';
  };
  await count();
  at('form').onsubmit = async (event) => {
    event.preventDefault();
    const said = text.value.trim();
    if (!said) return;
    await trameOutbox.add({ account: here.account, space: here.space, text: said });
    text.value = '';
    await count();
    if (navigator.onLine) location.reload();
  };
})();
