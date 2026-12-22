import { rowsOf } from './statements';
import { tables } from './cas';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getDocument, GlobalWorkerOptions, PasswordResponses } from 'pdfjs-dist';
export async function readPdf(
  bytes: ArrayBuffer,
  signal: AbortSignal,
  request: (retry: boolean, submit: (password: string) => void) => void,
  progress: (s: string) => void,
) {
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = worker;
  const task = getDocument({
    data: bytes,
    useWorkerFetch: false,
    useWasm: false,
  });
  const stop = () => void task.destroy();
  signal.addEventListener('abort', stop);
  task.onPassword = (submit: (password: string) => void, reason: number) =>
    request(reason === PasswordResponses.INCORRECT_PASSWORD, submit);
  try {
    const doc = await task.promise,
      rows: Parameters<typeof tables>[0] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      progress('Reading page ' + i + ' / ' + doc.numPages);
      const page = await doc.getPage(i);
      rows.push(
        ...rowsOf((await page.getTextContent()).items.filter((x) => 'str' in x)).map((r) => ({
          ...r,
          page: i,
        })),
      );
      page.cleanup();
    }
    const result = tables(rows);
    for (const sheet of result.sheets) {
      if (!sheet.accountId) continue;
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(sheet.accountId),
      );
      sheet.accountId = Array.from(new Uint8Array(digest), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
    }
    return { ...result, accountId: result.sheets[result.index].accountId };
  } finally {
    signal.removeEventListener('abort', stop);
    if (!signal.aborted) await task.destroy();
  }
}
