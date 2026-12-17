import ExcelJS from 'exceljs';

const TICKER_REGEX = /^[A-Z0-9.\-]{1,12}$/;

function clamp(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function finite(n: number, fallback = 0): number {
  return Number.isFinite(n) ? n : fallback;
}

function colLetter(colNum: number): string {
  let s = '';
  let n = colNum;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function isFinancialSector(sector: string, industry: string): boolean {
  const txt = `${sector} ${industry}`.toLowerCase();
  return ['financial', 'bank', 'nbfc', 'insurance', 'credit'].some((kw) =>
    txt.includes(kw),
  );
}

export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ detail: 'Invalid JSON payload.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const ticker = (body.ticker || {}) as Record<string, unknown>;
  const assumptions = (body.assumptions || {}) as Record<string, unknown>;
  const wacc = (body.waccInputs || {}) as Record<string, unknown>;
  const overrides = (body.overrides || {}) as Record<string, unknown>;

  const symbol = String(ticker.symbol || '').trim().toUpperCase();
  if (!TICKER_REGEX.test(symbol)) {
    return new Response(JSON.stringify({ detail: 'Invalid ticker symbol.' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const name = String(ticker.name || symbol).slice(0, 80);
  const currencySymbol = String(ticker.currencySymbol || '$').slice(0, 4);
  const unitLabel = ticker.unitLabel === 'Cr' ? 'Cr' : 'M';
  const sector = String(ticker.sector || '');
  const industry = String(ticker.industry || '');
  const isBank = isFinancialSector(sector, industry);

  const spotPrice = clamp(ticker.spotPrice, 0.01, 10_000_000, 100);
  const dilutedShares = clamp(ticker.dilutedShares, 0.001, 10_000_000, 100);
  const ltmRevenue = clamp(ticker.ltmRevenue, 0, 100_000_000, 1000);
  const cash = clamp(ticker.cashAndInvestments, 0, 100_000_000, 0);
  const debt = clamp(ticker.totalDebt, 0, 100_000_000, 0);
  const minority = clamp(ticker.minorityInterest, 0, 100_000_000, 0);
  const preferred = clamp(ticker.preferredStock, 0, 100_000_000, 0);
  const currentBookValue = clamp(ticker.currentBookValue, 1, 100_000_000, 1000);

  const rf = clamp(wacc.riskFreeRate, 0, 20, 4.35);
  const beta = clamp(wacc.beta, 0.1, 5, 1.0);
  const erp = clamp(wacc.equityRiskPremium, 0.5, 15, 4.5);
  const kd = clamp(wacc.preTaxCostOfDebt, 0, 25, 5.0);
  const debtWeight = clamp(wacc.debtToCapitalWeight, 0, 95, 10);

  const horizon = assumptions.horizonYears === 5 ? 5 : 10;
  const revGrowth = clamp(assumptions.revenueGrowth, -50, 100, 10);
  const ebitMargin = clamp(assumptions.ebitMargin, -50, 90, 20);
  const taxRate = clamp(assumptions.taxRate, 0, 60, 25);
  const daPct = clamp(assumptions.daPctRev, 0, 50, 3.5);
  const capexPct = clamp(assumptions.capexPctRev, 0, 80, 4.5);
  const nwcPct = clamp(assumptions.nwcPctDeltaRev, -50, 50, 2.0);
  const tg = clamp(assumptions.terminalGrowth, -5, 15, 4.0);
  const roe = clamp(assumptions.roe, -50, 200, 16);
  const retention = clamp(assumptions.retentionRatio, 0, 100, 75);
  const useCustomWacc = Boolean(assumptions.useCustomWacc);
  const waccOverride = clamp(assumptions.waccOverride, 1, 35, 10);

  // Pre-computed decimal rates matching Excel Assumptions sheet
  const rfDec = rf / 100;
  const erpDec = erp / 100;
  const kdDec = kd / 100;
  const dwDec = debtWeight / 100;
  const taxDec = taxRate / 100;
  const keDec = clamp(rfDec + beta * erpDec, 0.01, 0.35);
  const waccCalcDec = clamp(
    (1 - dwDec) * keDec + dwDec * kdDec * (1 - taxDec),
    0.01,
    0.35,
  );
  const discountRateDec = isBank
    ? useCustomWacc
      ? waccOverride / 100
      : keDec
    : useCustomWacc
      ? waccOverride / 100
      : waccCalcDec;

  const revGrowthDec = revGrowth / 100;
  const ebitMarginDec = ebitMargin / 100;
  const daDec = daPct / 100;
  const capexDec = capexPct / 100;
  const nwcDec = nwcPct / 100;
  const tgDec = tg / 100;
  const roeDec = roe / 100;
  const retentionDec = retention / 100;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'AXIOM Institutional Valuation Terminal';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF121214' },
  };
  const subFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF5F5F7' },
  };
  const hiFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE5E5EA' },
  };
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFD4D4D8' } },
    left: { style: 'thin', color: { argb: 'FFD4D4D8' } },
    bottom: { style: 'thin', color: { argb: 'FFD4D4D8' } },
    right: { style: 'thin', color: { argb: 'FFD4D4D8' } },
  };

  // =========================================================================
  // SHEET 1: Assumptions
  // =========================================================================
  const wsA = wb.addWorksheet('Assumptions');
  wsA.mergeCells('A1:E1');
  wsA.getCell('A1').value = `AXIOM // VALUATION ASSUMPTIONS — ${symbol} (${name})`;
  wsA.getCell('A1').fill = headerFill;
  wsA.getCell('A1').font = {
    name: 'Calibri',
    size: 12,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  wsA.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsA.getRow(1).height = 28;

  const assumpRows: Array<
    [number, string, string | number | { formula: string; result: number }, string]
  > = [
    [3, 'Ticker Symbol', symbol, '@'],
    [4, 'Currency / Scale', `${currencySymbol} ${unitLabel}`, '@'],
    [5, 'Spot Price', finite(spotPrice), '0.00'],
    [6, 'Diluted Shares', finite(dilutedShares), '#,##0.00'],
    [7, 'Risk-Free Rate (Rf)', finite(rfDec), '0.00%'],
    [8, 'Equity Beta (Beta)', finite(beta), '0.00'],
    [9, 'Equity Risk Premium (ERP)', finite(erpDec), '0.00%'],
    [10, 'Cost of Equity (Ke)', { formula: 'B7+B8*B9', result: finite(keDec) }, '0.00%'],
    [11, 'Pre-Tax Cost of Debt (Kd)', finite(kdDec), '0.00%'],
    [12, 'Debt / Capital Weight', finite(dwDec), '0.0%'],
    [13, 'Effective Tax Rate', finite(taxDec), '0.0%'],
    [
      14,
      'Discount Rate (Ke if Bank else WACC)',
      useCustomWacc
        ? finite(discountRateDec)
        : isBank
          ? { formula: 'B10', result: finite(keDec) }
          : { formula: '(1-B12)*B10+B12*B11*(1-B13)', result: finite(waccCalcDec) },
      '0.00%',
    ],
    [15, 'Revenue Growth (CAGR)', finite(revGrowthDec), '0.0%'],
    [16, 'Target EBIT Margin', finite(ebitMarginDec), '0.0%'],
    [17, 'D&A % of Revenue', finite(daDec), '0.0%'],
    [18, 'CapEx % of Revenue', finite(capexDec), '0.0%'],
    [19, 'dNWC % of dRevenue', finite(nwcDec), '0.0%'],
    [20, 'Terminal Growth Rate (g)', finite(tgDec), '0.00%'],
    [21, 'Base LTM Revenue', finite(ltmRevenue), '#,##0.0'],
    [22, 'Cash & ST Investments', finite(cash), '#,##0.0'],
    [23, 'Total Debt', finite(debt), '#,##0.0'],
    [24, 'Minority Interest', finite(minority), '#,##0.0'],
    [25, 'Preferred Stock', finite(preferred), '#,##0.0'],
    [26, 'Current Book Value (Banks)', finite(currentBookValue), '#,##0.0'],
    [27, 'Target ROE (Banks)', finite(roeDec), '0.0%'],
    [28, 'Retention Ratio (Banks)', finite(retentionDec), '0.0%'],
  ];

  for (const [r, label, val, fmt] of assumpRows) {
    const cLabel = wsA.getCell(`A${r}`);
    cLabel.value = label;
    cLabel.fill = subFill;
    cLabel.border = thinBorder;
    cLabel.font = { name: 'Calibri', size: 10, color: { argb: 'FF1D1D1F' } };

    const cVal = wsA.getCell(`B${r}`);
    cVal.value = val as ExcelJS.CellValue;
    cVal.numFmt = fmt;
    cVal.border = thinBorder;
    cVal.alignment = { horizontal: 'right' };
    cVal.font = {
      name: 'Calibri',
      size: 10,
      bold: typeof val === 'number',
      color: { argb: 'FF000000' },
    };
  }

  wsA.getColumn('A').width = 38;
  wsA.getColumn('B').width = 24;
  wsA.getColumn('C').width = 18;
  wsA.getColumn('D').width = 18;
  wsA.getColumn('E').width = 18;

  // =========================================================================
  // SHEET 2: DCF_Model (100% live Excel formulas + pre-computed results)
  // =========================================================================
  const wsD = wb.addWorksheet('DCF_Model');
  const lastCol = colLetter(horizon + 1);
  wsD.mergeCells(`A1:${lastCol}1`);
  wsD.getCell('A1').value = `AXIOM // ${
    isBank ? 'RESIDUAL INCOME MODEL' : 'UNLEVERED FCFF DCF MODEL'
  } — ${symbol} (${currencySymbol} ${unitLabel})`;
  wsD.getCell('A1').fill = headerFill;
  wsD.getCell('A1').font = {
    name: 'Calibri',
    size: 12,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  wsD.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsD.getRow(1).height = 28;

  wsD.getCell('A3').value = 'LINE ITEM';
  wsD.getCell('A3').fill = hiFill;
  wsD.getCell('A3').font = { name: 'Calibri', size: 10, bold: true };
  wsD.getCell('A3').border = thinBorder;
  wsD.getColumn('A').width = 32;

  for (let y = 1; y <= horizon; y++) {
    const col = colLetter(y + 1);
    const cell = wsD.getCell(`${col}3`);
    cell.value = `Year ${y}`;
    cell.fill = hiFill;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'right' };
    wsD.getColumn(col).width = 15;
  }

  const fcffSchedule: number[] = [];
  const excessReturnSchedule: number[] = [];

  if (!isBank) {
    const labels: Array<[number, string, boolean]> = [
      [4, 'Revenue', false],
      [5, 'EBIT', false],
      [6, 'NOPAT', false],
      [7, '(+) D&A', false],
      [8, '(-) CapEx', false],
      [9, '(-) dNWC', false],
      [10, 'Unlevered FCFF', true],
      [11, 'Discount Factor', false],
      [12, 'PV of FCFF', true],
    ];
    for (const [r, lbl, bold] of labels) {
      const cell = wsD.getCell(`A${r}`);
      cell.value = lbl;
      cell.font = { name: 'Calibri', size: 10, bold };
      cell.border = thinBorder;
    }

    let prevRev = ltmRevenue;
    let pvExplicitSum = 0;
    let lastDf = 1;

    for (let y = 1; y <= horizon; y++) {
      const col = colLetter(y + 1);
      const prevCol = colLetter(y);
      const idx = y - 1;

      const revOverride = overrides[`${idx}:revenue`];
      const revVal =
        revOverride !== undefined && Number.isFinite(Number(revOverride))
          ? Math.max(0, Number(revOverride))
          : prevRev * (1 + revGrowthDec);

      const ebitOverride = overrides[`${idx}:ebit`];
      const ebitVal =
        ebitOverride !== undefined && Number.isFinite(Number(ebitOverride))
          ? Number(ebitOverride)
          : revVal * ebitMarginDec;

      const nopatVal = ebitVal * (1 - taxDec);

      const daOverride = overrides[`${idx}:da`];
      const daVal =
        daOverride !== undefined && Number.isFinite(Number(daOverride))
          ? Number(daOverride)
          : revVal * daDec;

      const capexOverride = overrides[`${idx}:capex`];
      const capexVal =
        capexOverride !== undefined && Number.isFinite(Number(capexOverride))
          ? Number(capexOverride)
          : revVal * capexDec;

      const nwcOverride = overrides[`${idx}:nwcChange`];
      const nwcVal =
        nwcOverride !== undefined && Number.isFinite(Number(nwcOverride))
          ? Number(nwcOverride)
          : (revVal - prevRev) * nwcDec;

      const fcffVal = nopatVal + daVal - capexVal - nwcVal;
      const dfVal = 1 / Math.pow(1 + discountRateDec, y);
      const pvVal = fcffVal * dfVal;

      fcffSchedule.push(fcffVal);
      pvExplicitSum += pvVal;
      lastDf = dfVal;
      prevRev = revVal;

      const setOverrideOrFormula = (
        row: number,
        field: string,
        formula: string,
        computed: number,
      ) => {
        const key = `${idx}:${field}`;
        const c = wsD.getCell(`${col}${row}`);
        if (overrides[key] !== undefined && Number.isFinite(Number(overrides[key]))) {
          c.value = finite(Number(overrides[key]));
        } else {
          c.value = { formula, result: finite(computed) };
        }
      };

      setOverrideOrFormula(
        4,
        'revenue',
        y === 1 ? 'Assumptions!$B$21*(1+Assumptions!$B$15)' : `${prevCol}4*(1+Assumptions!$B$15)`,
        revVal,
      );
      setOverrideOrFormula(5, 'ebit', `${col}4*Assumptions!$B$16`, ebitVal);
      wsD.getCell(`${col}6`).value = {
        formula: `${col}5*(1-Assumptions!$B$13)`,
        result: finite(nopatVal),
      };
      setOverrideOrFormula(7, 'da', `${col}4*Assumptions!$B$17`, daVal);
      setOverrideOrFormula(8, 'capex', `${col}4*Assumptions!$B$18`, capexVal);
      setOverrideOrFormula(
        9,
        'nwcChange',
        y === 1
          ? `(${col}4-Assumptions!$B$21)*Assumptions!$B$19`
          : `(${col}4-${prevCol}4)*Assumptions!$B$19`,
        nwcVal,
      );
      wsD.getCell(`${col}10`).value = {
        formula: `${col}6+${col}7-${col}8-${col}9`,
        result: finite(fcffVal),
      };
      wsD.getCell(`${col}11`).value = {
        formula: `1/((1+Assumptions!$B$14)^${y})`,
        result: finite(dfVal),
      };
      wsD.getCell(`${col}12`).value = {
        formula: `${col}10*${col}11`,
        result: finite(pvVal),
      };

      for (let r = 4; r <= 12; r++) {
        const c = wsD.getCell(`${col}${r}`);
        c.numFmt = r === 11 ? '0.000' : '#,##0.0';
        c.font = { name: 'Calibri', size: 10, bold: r === 10 || r === 12 };
        c.border = thinBorder;
      }
    }

    const lastFcff = fcffSchedule[fcffSchedule.length - 1] ?? 0;
    const isConvergent = discountRateDec > tgDec;
    const tvVal = isConvergent
      ? (lastFcff * (1 + tgDec)) / (discountRateDec - tgDec)
      : 0;
    const pvTvVal = tvVal * lastDf;
    const evVal = pvExplicitSum + pvTvVal;
    const eqVal = evVal + cash - debt - minority - preferred;
    const intrinsicPerShare = Math.max(0, eqVal / Math.max(dilutedShares, 0.0001));
    const upsideDec =
      spotPrice > 0 ? (intrinsicPerShare - spotPrice) / spotPrice : 0;

    const bridge: Array<[number, string, string, number, string, boolean]> = [
      [14, 'PV of Explicit FCFF', `SUM(B12:${lastCol}12)`, pvExplicitSum, '#,##0.0', false],
      [
        15,
        'Terminal Value (Gordon Growth)',
        `IF(Assumptions!$B$14<=Assumptions!$B$20,0,(${lastCol}10*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20))`,
        tvVal,
        '#,##0.0',
        false,
      ],
      [16, 'PV of Terminal Value', `B15*${lastCol}11`, pvTvVal, '#,##0.0', false],
      [17, 'Enterprise Value', 'B14+B16', evVal, '#,##0.0', true],
      [18, '(+) Cash & ST Investments', 'Assumptions!$B$22', cash, '#,##0.0', false],
      [19, '(-) Total Debt', 'Assumptions!$B$23', debt, '#,##0.0', false],
      [20, '(-) Minority Interest', 'Assumptions!$B$24', minority, '#,##0.0', false],
      [21, '(-) Preferred Stock', 'Assumptions!$B$25', preferred, '#,##0.0', false],
      [22, 'Implied Equity Value', 'B17+B18-B19-B20-B21', eqVal, '#,##0.0', true],
      [23, 'Diluted Shares', 'Assumptions!$B$6', dilutedShares, '#,##0.00', false],
      [24, 'Intrinsic Value / Share', 'MAX(0,B22/B23)', intrinsicPerShare, '0.00', true],
      [25, 'Implied Upside / (Downside)', '(B24-Assumptions!$B$5)/Assumptions!$B$5', upsideDec, '0.0%', true],
    ];

    for (const [r, lbl, formula, result, fmt, bold] of bridge) {
      const cl = wsD.getCell(`A${r}`);
      cl.value = lbl;
      cl.fill = bold ? hiFill : subFill;
      cl.font = { name: 'Calibri', size: 10, bold };
      cl.border = thinBorder;

      const cv = wsD.getCell(`B${r}`);
      cv.value = { formula, result: finite(result) };
      cv.numFmt = fmt;
      cv.fill = bold ? hiFill : subFill;
      cv.font = { name: 'Calibri', size: 10, bold };
      cv.border = thinBorder;
    }
  } else {
    const labels: Array<[number, string, boolean]> = [
      [4, 'Beginning Book Value', false],
      [5, 'Net Income', false],
      [6, 'Equity Charge (Ke)', false],
      [7, 'Excess Return', true],
      [8, 'Discount Factor', false],
      [9, 'PV of Excess Return', true],
      [10, 'Ending Book Value', false],
    ];
    for (const [r, lbl, bold] of labels) {
      const cell = wsD.getCell(`A${r}`);
      cell.value = lbl;
      cell.font = { name: 'Calibri', size: 10, bold };
      cell.border = thinBorder;
    }

    let prevEndBv = currentBookValue;
    let pvExcessSum = 0;
    let lastDf = 1;

    for (let y = 1; y <= horizon; y++) {
      const col = colLetter(y + 1);
      const prevCol = colLetter(y);
      const idx = y - 1;
      const bvOverride = overrides[`${idx}:bookValue`];
      const niOverride = overrides[`${idx}:netIncome`];

      const begBvVal =
        bvOverride !== undefined && Number.isFinite(Number(bvOverride))
          ? Math.max(0, Number(bvOverride))
          : prevEndBv;
      const niVal =
        niOverride !== undefined && Number.isFinite(Number(niOverride))
          ? Number(niOverride)
          : begBvVal * roeDec;
      const eqChargeVal = begBvVal * discountRateDec;
      const excessVal = niVal - eqChargeVal;
      const dfVal = 1 / Math.pow(1 + discountRateDec, y);
      const pvVal = excessVal * dfVal;
      const endBvVal = begBvVal + niVal * retentionDec;

      excessReturnSchedule.push(excessVal);
      pvExcessSum += pvVal;
      lastDf = dfVal;
      prevEndBv = endBvVal;

      wsD.getCell(`${col}4`).value =
        bvOverride !== undefined && Number.isFinite(Number(bvOverride))
          ? finite(Number(bvOverride))
          : {
              formula: y === 1 ? 'Assumptions!$B$26' : `${prevCol}10`,
              result: finite(begBvVal),
            };

      wsD.getCell(`${col}5`).value =
        niOverride !== undefined && Number.isFinite(Number(niOverride))
          ? finite(Number(niOverride))
          : { formula: `${col}4*Assumptions!$B$27`, result: finite(niVal) };

      wsD.getCell(`${col}6`).value = {
        formula: `${col}4*Assumptions!$B$14`,
        result: finite(eqChargeVal),
      };
      wsD.getCell(`${col}7`).value = {
        formula: `${col}5-${col}6`,
        result: finite(excessVal),
      };
      wsD.getCell(`${col}8`).value = {
        formula: `1/((1+Assumptions!$B$14)^${y})`,
        result: finite(dfVal),
      };
      wsD.getCell(`${col}9`).value = {
        formula: `${col}7*${col}8`,
        result: finite(pvVal),
      };
      wsD.getCell(`${col}10`).value = {
        formula: `${col}4+${col}5*Assumptions!$B$28`,
        result: finite(endBvVal),
      };

      for (let r = 4; r <= 10; r++) {
        const c = wsD.getCell(`${col}${r}`);
        c.numFmt = r === 8 ? '0.000' : '#,##0.0';
        c.font = { name: 'Calibri', size: 10, bold: r === 7 || r === 9 };
        c.border = thinBorder;
      }
    }

    const lastExcess = excessReturnSchedule[excessReturnSchedule.length - 1] ?? 0;
    const isConvergent = discountRateDec > tgDec;
    const pvTerminalExcess = isConvergent
      ? ((lastExcess * (1 + tgDec)) / (discountRateDec - tgDec)) * lastDf
      : 0;
    const eqVal = currentBookValue + pvExcessSum + pvTerminalExcess;
    const intrinsicPerShare = Math.max(0, eqVal / Math.max(dilutedShares, 0.0001));
    const upsideDec =
      spotPrice > 0 ? (intrinsicPerShare - spotPrice) / spotPrice : 0;

    const bridge: Array<[number, string, string, number, string, boolean]> = [
      [14, 'Current Book Value', 'Assumptions!$B$26', currentBookValue, '#,##0.0', false],
      [15, 'PV of Explicit Excess Returns', `SUM(B9:${lastCol}9)`, pvExcessSum, '#,##0.0', false],
      [
        16,
        'PV of Terminal Excess Return',
        `IF(Assumptions!$B$14<=Assumptions!$B$20,0,((${lastCol}7*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20))*${lastCol}8)`,
        pvTerminalExcess,
        '#,##0.0',
        false,
      ],
      [17, 'Implied Equity Value', 'B14+B15+B16', eqVal, '#,##0.0', true],
      [23, 'Diluted Shares', 'Assumptions!$B$6', dilutedShares, '#,##0.00', false],
      [24, 'Intrinsic Value / Share', 'MAX(0,B17/B23)', intrinsicPerShare, '0.00', true],
      [25, 'Implied Upside / (Downside)', '(B24-Assumptions!$B$5)/Assumptions!$B$5', upsideDec, '0.0%', true],
    ];

    for (const [r, lbl, formula, result, fmt, bold] of bridge) {
      const cl = wsD.getCell(`A${r}`);
      cl.value = lbl;
      cl.fill = bold ? hiFill : subFill;
      cl.font = { name: 'Calibri', size: 10, bold };
      cl.border = thinBorder;

      const cv = wsD.getCell(`B${r}`);
      cv.value = { formula, result: finite(result) };
      cv.numFmt = fmt;
      cv.fill = bold ? hiFill : subFill;
      cv.font = { name: 'Calibri', size: 10, bold };
      cv.border = thinBorder;
    }
  }

  // =========================================================================
  // SHEET 3: Sensitivity_Matrix (5x5 cross-sheet live formulas + results)
  // =========================================================================
  const wsS = wb.addWorksheet('Sensitivity_Matrix');
  wsS.mergeCells('A1:G1');
  wsS.getCell('A1').value = `AXIOM // 5x5 SENSITIVITY MATRIX — ${symbol}`;
  wsS.getCell('A1').fill = headerFill;
  wsS.getCell('A1').font = {
    name: 'Calibri',
    size: 12,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  wsS.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsS.getRow(1).height = 28;

  wsS.getCell('B3').value = 'Terminal g \\ Discount Rate';
  wsS.getCell('B3').fill = hiFill;
  wsS.getCell('B3').font = { name: 'Calibri', size: 10, bold: true };
  wsS.getCell('B3').border = thinBorder;
  wsS.getColumn('A').width = 4;
  wsS.getColumn('B').width = 24;

  const colRates: number[] = [];
  for (let cOffset = 0; cOffset < 5; cOffset++) {
    const col = colLetter(3 + cOffset);
    const delta = (cOffset - 2) * 0.005;
    const rateVal = clamp(discountRateDec + delta, 0.01, 0.35);
    colRates.push(rateVal);

    const cell = wsS.getCell(`${col}3`);
    cell.value = {
      formula: `MAX(0.01,Assumptions!$B$14+(${delta}))`,
      result: finite(rateVal),
    };
    cell.numFmt = '0.00%';
    cell.fill = hiFill;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.border = thinBorder;
    wsS.getColumn(col).width = 15;
  }

  for (let rOffset = 0; rOffset < 5; rOffset++) {
    const rowNum = 4 + rOffset;
    const deltaTg = (rOffset - 2) * 0.005;
    const rowTgVal = clamp(tgDec + deltaTg, 0.0, 0.15);

    const hdr = wsS.getCell(`B${rowNum}`);
    hdr.value = {
      formula: `MAX(0,Assumptions!$B$20+(${deltaTg}))`,
      result: finite(rowTgVal),
    };
    hdr.numFmt = '0.00%';
    hdr.fill = hiFill;
    hdr.font = { name: 'Calibri', size: 10, bold: true };
    hdr.border = thinBorder;

    for (let cOffset = 0; cOffset < 5; cOffset++) {
      const col = colLetter(3 + cOffset);
      const colRateVal = colRates[cOffset];
      const cell = wsS.getCell(`${col}${rowNum}`);

      const formula = !isBank
        ? `IF(${col}$3<=$B${rowNum},0,MAX(0,(NPV(${col}$3,DCF_Model!$B$10:${lastCol}10)+((DCF_Model!$${lastCol}$10*(1+$B${rowNum}))/(${col}$3-$B${rowNum}))/((1+${col}$3)^${horizon})+Assumptions!$B$22-Assumptions!$B$23-Assumptions!$B$24-Assumptions!$B$25)/Assumptions!$B$6))`
        : `IF(${col}$3<=$B${rowNum},0,MAX(0,(Assumptions!$B$26+NPV(${col}$3,DCF_Model!$B$7:${lastCol}7)+((DCF_Model!$${lastCol}$7*(1+$B${rowNum}))/(${col}$3-$B${rowNum}))/((1+${col}$3)^${horizon}))/Assumptions!$B$6))`;

      let computedPrice = 0;
      if (colRateVal > rowTgVal) {
        if (!isBank) {
          let pvExp = 0;
          for (let i = 0; i < fcffSchedule.length; i++) {
            pvExp += fcffSchedule[i] / Math.pow(1 + colRateVal, i + 1);
          }
          const lastF = fcffSchedule[fcffSchedule.length - 1] ?? 0;
          const pvTv =
            ((lastF * (1 + rowTgVal)) / (colRateVal - rowTgVal)) /
            Math.pow(1 + colRateVal, horizon);
          const eq = pvExp + pvTv + cash - debt - minority - preferred;
          computedPrice = Math.max(0, eq / Math.max(dilutedShares, 0.0001));
        } else {
          let pvExp = 0;
          for (let i = 0; i < excessReturnSchedule.length; i++) {
            pvExp += excessReturnSchedule[i] / Math.pow(1 + colRateVal, i + 1);
          }
          const lastE = excessReturnSchedule[excessReturnSchedule.length - 1] ?? 0;
          const pvTv =
            ((lastE * (1 + rowTgVal)) / (colRateVal - rowTgVal)) /
            Math.pow(1 + colRateVal, horizon);
          const eq = currentBookValue + pvExp + pvTv;
          computedPrice = Math.max(0, eq / Math.max(dilutedShares, 0.0001));
        }
      }

      cell.value = { formula, result: finite(computedPrice) };
      cell.numFmt = '0.00';
      cell.fill = rOffset === 2 && cOffset === 2 ? hiFill : subFill;
      cell.font = { name: 'Calibri', size: 10, bold: rOffset === 2 && cOffset === 2 };
      cell.border = thinBorder;
    }
  }

  const out = await wb.xlsx.writeBuffer();
  return new Response(out as ArrayBuffer, {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${symbol}_AXIOM_DCF.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
