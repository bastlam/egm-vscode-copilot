// Where the phone keeps its only link: IndexedDB, which can hold a key that nobody can read out.

/** One transaction on the only table; resolves once it is really written. */
function run(open, mode, work) {
  return open.then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction('kept', mode);
    const request = work(transaction.objectStore('kept'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  }));
}

export function openStore(name = 'egm-companion') {
  const open = new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kept');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return {
    get: () => run(open, 'readonly', (kept) => kept.get('link')),
    set: (link) => run(open, 'readwrite', (kept) => kept.put(link, 'link')),
    /** Erases this link, not another one that took its place. */
    delete: (linkId) => run(open, 'readwrite', (kept) => {
      const request = kept.get('link');
      request.onsuccess = () => { if (request.result?.linkId === linkId) kept.clear(); };
      return request;
    }),
    note: (seen) => run(open, 'readwrite', (kept) => kept.put(seen, 'seen')),
    noted: () => run(open, 'readonly', (kept) => kept.get('seen')),
  };
}
