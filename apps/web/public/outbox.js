// What waits on this device (spec 075): notes written without a network, and what another app shared.
// Read by the service worker, the offline page and the console, so all three speak of the same things.
(function (scope) {
  function open() {
    return new Promise((done, fail) => {
      const asked = indexedDB.open('trame-outbox', 1);
      asked.onupgradeneeded = () => {
        for (const name of ['items', 'one'])
          asked.result.createObjectStore(name, { keyPath: 'id' });
      };
      asked.onsuccess = () => done(asked.result);
      asked.onerror = () => fail(asked.error);
    });
  }
  async function on(store, mode, work) {
    const db = await open();
    try {
      return await new Promise((done, fail) => {
        const tx = db.transaction(store, mode);
        const asked = work(tx.objectStore(store));
        tx.oncomplete = () => done(asked && asked.result);
        tx.onerror = tx.onabort = () => fail(tx.error);
      });
    } finally {
      db.close();
    }
  }
  scope.trameOutbox = {
    /** One thing to send: { account, space, text } or { account, space, ops }. */
    add: (item) =>
      on('items', 'readwrite', (s) => s.put({ id: crypto.randomUUID(), at: Date.now(), ...item })),
    all: async (account) =>
      (await on('items', 'readonly', (s) => s.getAll()))
        .filter((i) => i.account === account)
        .sort((a, b) => a.at - b.at),
    drop: (id) => on('items', 'readwrite', (s) => s.delete(id)),
    /** Who last used Trame here, and in which space: whom an offline note belongs to. */
    setHere: (here) => on('one', 'readwrite', (s) => s.put({ id: 'here', ...here })),
    here: () => on('one', 'readonly', (s) => s.get('here')),
    leave: () => on('one', 'readwrite', (s) => (s.delete('share'), s.delete('here'))),
    putShare: (share) => on('one', 'readwrite', (s) => s.put({ id: 'share', ...share })),
    share: () => on('one', 'readonly', (s) => s.get('share')),
    dropShare: () => on('one', 'readwrite', (s) => s.delete('share')),
  };
})(self);
