import type { Report } from './report';
import { allocation } from './report';
import { amounts } from './engine';
import { fields, keys } from './csv';
export async function workbook(r: Report) {
  const { Workbook } = await import('exceljs');
  const w = new Workbook();
  function sheet(
    name: string,
    headers: string[],
    rows: unknown[][],
    dates: number[] = [],
    percent: number[] = [],
  ) {
    const s = w.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    s.addRow(headers);
    s.addRows(rows);
    s.columns.forEach((c, i) => {
      c.width = i === 0 ? 28 : 21;
      c.numFmt = dates.includes(i)
        ? 'yyyy-mm-dd'
        : percent.includes(i)
          ? '0.00%'
          : '#,##0.00######;[Red](#,##0.00######);0.00';
    });
    s.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, rows.length + 1), column: headers.length },
    };
    s.getRow(1).eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18181B' } };
    });
    s.getRow(1).height = 26;
    return s;
  }
  const n = r.rows.length + 1;
  const total = (col: string, v: number | null) =>
    v == null
      ? 'Incomplete'
      : n === 1
        ? 0
        : { formula: 'SUM(Holdings!' + col + '2:' + col + n + ')', result: v };
  const info = sheet(
    'Portfolio Summary',
    ['As of ' + r.date, r.base],
    [
      ['Remaining basis', total('D', r.incompleteBasis ? null : r.cost)],
      ['Securities', total('F', r.securities)],
      ['Cash', r.cash ?? 'Holdings only'],
      ['Total value', r.value ?? 'Incomplete'],
      ['Realised', r.real],
      ['Unrealised', total('G', r.unreal)],
      ['Gain including income', r.gain],
      ['Charges', r.charges],
      ['XIRR', r.irr.rate ?? 'N/A'],
      ['Method', r.cash == null ? 'Investment cash flows' : 'External flows and terminal value'],
      ['Market data', 'Yahoo Finance / MFapi · may be delayed'],
      ['Accounting', 'FIFO · trade dates · not a tax report'],
      ['XIRR note', r.irr.reason],
      ['Coverage', r.issues.length + ' data health issues'],
    ],
  );
  info.getColumn(2).width = 58;
  info.getCell('B10').numFmt = '0.00%';
  const h = sheet(
    'Holdings',
    [
      'Symbol',
      'Exchange',
      'Units',
      'Basis',
      'Price in ' + r.base,
      'Value',
      'Unrealised',
      'Return',
      'As of',
    ],
    r.rows.map((x, i) => [
      x.t.symbol,
      x.t.exchange,
      +x.qty,
      x.unknown ? null : +x.cost,
      x.price,
      x.active && x.value != null
        ? { formula: 'C' + (i + 2) + '*E' + (i + 2), result: x.value }
        : x.value,
      x.gain == null ? null : { formula: 'F' + (i + 2) + '-D' + (i + 2), result: x.gain },
      x.roi,
      x.asOf ? new Date(x.asOf) : null,
    ]),
    [8],
    [7],
  );
  h.getColumn(3).numFmt = '0.00##############';
  sheet(
    'Transaction Ledger',
    Object.values(fields),
    r.events.map(({ t }) =>
      keys.map((k) =>
        k === 'date' || k === 'settlement'
          ? t[k]
            ? new Date(t[k])
            : null
          : [
                'qty',
                'price',
                'fx',
                'brokerage',
                'taxes',
                'other',
                'stt',
                'stamp',
                'gst',
                'exchangeFee',
              ].includes(k) && t[k]
            ? +t[k]
            : t[k],
      ),
    ),
    [0, 16],
  );
  sheet(
    'Purchase Lots',
    ['Symbol', 'Date', 'Account', 'Original', 'Remaining', 'Original cost', 'Open cost', 'Source'],
    r.rows.flatMap((x) =>
      x.lots.map((l) => [
        x.t.symbol,
        new Date(l.date),
        l.account,
        +l.original,
        +l.qty,
        +l.initial,
        +l.cost,
        l.id,
      ]),
    ),
    [1],
  );
  sheet(
    'Realised Gains',
    ['Symbol', 'Date', 'Account', 'Net proceeds', 'Matched cost', 'Realised'],
    r.events
      .filter((e) => e.matches.length && !e.t.type.startsWith('TRANSFER'))
      .map((e) => [
        e.t.symbol,
        new Date(e.t.date),
        e.t.account,
        +e.cost,
        +e.cost.minus(e.real),
        +e.real,
      ]),
    [1],
  );
  sheet(
    'Income & Charges',
    ['Symbol', 'Date', 'Type', 'Cash movement', 'Charges'],
    r.events.map((e) => [
      e.t.symbol,
      new Date(e.t.date),
      e.t.type,
      +e.cash,
      +amounts(e.t, r.base)
        .charges.mul(e.fx)
        .plus(['FEES', 'TAXES'].includes(e.t.type) ? e.gross.mul(e.fx) : 0),
    ]),
    [1],
  );
  const flows = r.irr.flows.filter((f) => f.included);
  const s = sheet(
    'XIRR Calculation',
    ['Date', 'Amount', 'Flow'],
    flows.map((f) => [new Date(f.date), f.amount, f.label]),
    [0],
  );
  const end = flows.length + 1;
  const row = s.addRow([
    'XIRR',
    r.irr.rate == null
      ? 'N/A'
      : { formula: 'XIRR(B2:B' + end + ',A2:A' + end + ',' + r.irr.rate + ')', result: r.irr.rate },
  ]);
  row.getCell(2).numFmt = '0.00%';
  sheet(
    'Asset Allocation',
    ['Class', 'Value', 'Weight'],
    r.securities
      ? allocation(r, 'Asset').map(([k, x]) => [k, x.value, x.value / r.securities!])
      : [],
    [],
    [2],
  );
  sheet(
    'Data Health',
    ['Symbol', 'Issue'],
    r.issues.map((i) => [i.t.symbol, i.msg]),
  ).getColumn(2).width = 65;
  return w;
}
