import { corr } from './analytics';
export function matrix(levels: Map<string, number>[]) {
  return levels.map((l, i) =>
    levels.slice(i).map((r) => {
      const keys = [...l.keys()].filter((k) => r.has(k));
      const changes = (s: Map<string, number>) =>
        keys.slice(1).map((k, t) => s.get(k)! / s.get(keys[t])! - 1);
      return {
        v: corr(changes(l), changes(r)),
        n: Math.max(0, keys.length - 1),
        start: keys[0],
        end: keys.at(-1),
      };
    }),
  );
}
if (typeof self !== 'undefined') self.onmessage = (e) => self.postMessage(matrix(e.data));
