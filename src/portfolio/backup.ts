import { validate, currency, fingerprints, replay } from './engine';
import { uid, type Book } from './model';
const signature = new TextEncoder().encode('AXIOM-PF-01');
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 10) throw Error('Use at least 10 characters');
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(books: Book[], password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(JSON.stringify({ version: 1, books }));
  const body = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: signature },
    await key(password, salt),
    bytes,
  );
  return new Blob([signature, salt, iv, body]);
}
export async function unseal(file: Blob, password: string): Promise<Book[]> {
  const bytes = new Uint8Array(await file.arrayBuffer()),
    i = signature.length;
  if (!signature.every((n, j) => bytes[j] === n)) throw Error('Unsupported backup format');
  const body = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: bytes.slice(i + 16, i + 28),
      additionalData: signature,
    },
    await key(password, bytes.slice(i, i + 16)),
    bytes.slice(i + 28),
  );
  const { version, books } = JSON.parse(new TextDecoder().decode(body));
  if (version !== 1 || !Array.isArray(books) || !books.length) throw Error('Invalid backup');
  for (const b of books) {
    if (
      typeof b.name !== 'string' ||
      !b.name ||
      typeof b.id !== 'string' ||
      !b.id ||
      !currency(b.base) ||
      !Array.isArray(b.accounts) ||
      !b.accounts.length ||
      b.accounts.some((a: unknown) => typeof a !== 'string' || !a) ||
      new Set(b.accounts).size !== b.accounts.length ||
      !Array.isArray(b.batches) ||
      new Set(b.rows.map((t: { id: string }) => t.id)).size !== b.rows.length
    )
      throw Error('Invalid portfolio');
    if (b.disclosures !== undefined) {
      if (!Array.isArray(b.disclosures)) throw Error('Invalid fund snapshots');
      for (const d of b.disclosures)
        if (
          !Array.isArray(d.rows) ||
          !currency(d.currency) ||
          typeof d.name !== 'string' ||
          ![
            d.target,
            d.detected ?? '',
            d.published,
            ...d.rows.flatMap((r: import('./holdings').HoldingLine) => [
              r.value,
              r.weight,
              r.qty,
              r.reference,
            ]),
          ].every((x) => typeof x === 'string' && (!x || /^-?\d+(?:\.\d+)?$/.test(x)))
        )
          throw Error('Invalid fund snapshot');
    }
    for (const t of b.pending || []) {
      if (t.type !== 'OPENING_BALANCE' || t.price) throw Error('Invalid pending position');
      validate(t, b, true);
    }
    replay(b);
  }
  return books;
}
export function restore(books: Book[], incoming: Book, mode: string) {
  if (mode === 'New')
    return [
      ...books,
      {
        ...incoming,
        id: uid(),
        archived: false,
        name: incoming.name + ' (restored)',
      },
    ];
  const existing = books.find((b) => b.id === incoming.id);
  if (!existing) throw Error('No matching ID. Restore as new.');
  if (mode === 'Replace') return books.map((b) => (b === existing ? incoming : b));
  if (existing.base !== incoming.base) throw Error('Base currency differs');
  if (existing.disclosures?.length || incoming.disclosures?.length)
    throw Error('Restore fund snapshots separately for review.');
  if (existing.pending?.length || incoming.pending?.length)
    throw Error('Restore pending positions separately for review.');
  const ids = new Map(existing.rows.map((t) => [t.id, t])),
    trades = new Set(existing.rows.map((t) => fingerprints(t).trade));
  const added = incoming.rows.filter((t) => {
    const old = ids.get(t.id);
    if (
      (old && JSON.stringify(old) !== JSON.stringify(t)) ||
      (!old && trades.has(fingerprints(t).trade))
    )
      throw Error('Conflicting or overlapping records. Restore separately for review.');
    return !old;
  });
  const merged = {
    ...existing,
    accounts: [...new Set([...existing.accounts, ...incoming.accounts])],
    rows: existing.rows.concat(added),
    batches: existing.batches.concat(
      incoming.batches.filter((x) => !existing.batches.some((y) => y.id === x.id)),
    ),
    updated: new Date().toISOString(),
    changes: existing.changes + added.length,
  };
  replay(merged);
  return books.map((b) => (b === existing ? merged : b));
}
