import { openDB } from 'idb';
import { book, type State } from './model';
export const connect = () =>
  openDB('axiom-portfolio', 2, {
    upgrade(db, old, _, tx) {
      if (old < 1) db.createObjectStore('ledger');
      if (old < 2) {
        db.createObjectStore('markets');
        const store = tx.objectStore('ledger');
        void store.get('state').then((s) => {
          if (s) return store.put({ hidden: false, ...s }, 'state');
        });
      }
    },
  });
export async function read(): Promise<State> {
  const db = await connect();
  try {
    const tx = db.transaction('ledger', 'readwrite');
    let s = await tx.store.get('state');
    if (!s) {
      const b = book();
      s = { rev: 0, books: [b], active: b.id, hidden: false };
      await tx.store.add(s, 'state');
    }
    await tx.done;
    return s;
  } finally {
    db.close();
  }
}
export async function write(s: State) {
  const db = await connect();
  try {
    const tx = db.transaction('ledger', 'readwrite');
    const prev = await tx.store.get('state');
    if (prev?.rev !== s.rev) throw Error('Portfolio changed elsewhere. Reload before continuing.');
    const next = { ...s, rev: s.rev + 1 };
    await Promise.all([tx.store.put(next, 'state'), tx.done]);
    return next;
  } finally {
    db.close();
  }
}
