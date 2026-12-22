import { parse, inspect, workbook } from './csv';
self.onmessage = async ({ data }) => {
  try {
    if (data.file instanceof File) {
      const bytes = await data.file.arrayBuffer();
      if (/\.xlsx?$/i.test(data.file.name)) {
        self.postMessage({ file: await workbook(bytes, data.file.name) });
        return;
      }
      let text = '';
      try {
        text = new TextDecoder(new Uint8Array(bytes)[0] === 255 ? 'utf-16le' : 'utf-8', {
          fatal: true,
        }).decode(bytes);
      } catch {
        text = new TextDecoder('windows-1252').decode(bytes);
      }
      self.postMessage({ file: parse(text) });
    } else {
      if (data.options.snapshot || data.file.map.isin !== undefined) {
        const { indexListings } = await import('./holdings');
        try {
          data.options.master = indexListings((await import('./listings.json')).default.listings);
        } catch {
          data.options.master = new Map();
        }
      }
      self.postMessage({
        review: inspect(data.file, data.options, (progress) => self.postMessage({ progress })),
      });
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
