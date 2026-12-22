import { parse, inspect } from './csv';
self.onmessage = async ({ data }) => {
  try {
    if (data.file instanceof File) {
      const bytes = await data.file.arrayBuffer();
      let text = '';
      try {
        text = new TextDecoder(new Uint8Array(bytes)[0] === 255 ? 'utf-16le' : 'utf-8', {
          fatal: true,
        }).decode(bytes);
      } catch {
        text = new TextDecoder('windows-1252').decode(bytes);
      }
      self.postMessage({ file: parse(text) });
    } else
      self.postMessage({
        review: inspect(data.file, data.options, (progress) => self.postMessage({ progress })),
      });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
