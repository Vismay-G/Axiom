// Synthetic inputs for local testing only. Run with npx vite-node scripts/portfolio-benchmark.ts
import { inspect, parse } from '../src/portfolio/csv';
import { book } from '../src/portfolio/model';
const samples = Array.from(
  { length: 100000 },
  (_, i) => '2024-01-01,TCS,' + (i % 2 ? 'SELL' : 'BUY') + ',1,100,' + i,
);
console.time('Parse and validate 100k');
const review = inspect(
  parse(['Date,Symbol,Transaction Type,Quantity,Price,Trade ID', ...samples].join('\n')),
  {
    b: book(),
    currency: 'INR',
    format: 'Auto',
    asset: 'Indian',
    account: 'Main',
    batch: 'benchmark',
    skip: [],
    keep: [],
  },
);
if (review.approved.length !== samples.length || review.error || review.projected[0][2] !== '0')
  throw Error('Unexpected replay');
console.timeEnd('Parse and validate 100k');
