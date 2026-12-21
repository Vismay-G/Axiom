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

  const kind = String(body.kind || 'equity');

  if (kind === 'mutual_fund') {
    const fund = (body.fund || {}) as Record<string, unknown>;
    const sip = (body.sip || {}) as Record<string, unknown>;

    const schemeName = String(fund.name || 'Mutual Fund').slice(0, 90);
    const schemeCode = String(fund.schemeCode || fund.symbol || fund.id || 'FUND').slice(0, 32);
    const amc = String(fund.amc || 'Asset Manager').slice(0, 60);
    const category = String(fund.category || 'Fund').slice(0, 50);
    const plan = String(fund.plan || 'Direct').slice(0, 20);
    const currency = String(fund.currency || 'INR');
    const latestNav = clamp(fund.latestNav, 0.01, 1_000_000, 100);
    const navDate = String(fund.navDate || '').slice(0, 20);
    const cagr1Y = typeof fund.cagr1Y === 'number' ? fund.cagr1Y / 100 : null;
    const cagr3Y = typeof fund.cagr3Y === 'number' ? fund.cagr3Y / 100 : null;
    const cagr5Y = typeof fund.cagr5Y === 'number' ? fund.cagr5Y / 100 : null;

    const monthlySip = clamp(sip.monthlySip, 0, 10_000_000, 15000);
    const initialLump = clamp(sip.initialLumpSum, 0, 100_000_000, 100000);
    const stepUpPct = clamp(sip.annualStepUpPct, 0, 50, 10);
    const horizonYears = Math.round(clamp(sip.horizonYears, 1, 25, 10));
    const expectedCagrPct = clamp(sip.expectedCagrPct, 0.1, 40, 12.5);

    const annualDec = expectedCagrPct / 100;
    const monthlyDec = Math.pow(1 + annualDec, 1 / 12) - 1;
    const stepDec = stepUpPct / 100;
    const numFmtCur = currency === 'INR' ? '#,##0' : '$#,##0';

    const wb = new ExcelJS.Workbook();
    wb.creator = 'AXIOM Institutional Valuation Terminal';
    wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;

    // Sheet 1: Fund_Summary
    const wsS = wb.addWorksheet('Fund_Summary');
    wsS.mergeCells('A1:D1');
    wsS.getCell('A1').value = `AXIOM // MUTUAL FUND WEALTH PROJECTION — ${schemeName}`;
    wsS.getCell('A1').fill = headerFill;
    wsS.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    wsS.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsS.getRow(1).height = 28;

    const summaryMeta: Array<[number, string, string | number | { formula: string; result: number }, string, boolean]> = [
      [3, 'Scheme Name', schemeName, '@', false],
      [4, 'AMFI Code / Symbol', schemeCode, '@', false],
      [5, 'Fund House (AMC)', amc, '@', false],
      [6, 'Category & Plan', `${category} · ${plan}`, '@', false],
      [7, 'Latest NAV', finite(latestNav), '0.00', false],
      [8, 'NAV Date', navDate || 'Latest', '@', false],
      [9, '1Y Trailing CAGR', cagr1Y !== null ? finite(cagr1Y) : 'N/A', cagr1Y !== null ? '0.0%' : '@', false],
      [10, '3Y Trailing CAGR', cagr3Y !== null ? finite(cagr3Y) : 'N/A', cagr3Y !== null ? '0.0%' : '@', false],
      [11, '5Y Trailing CAGR', cagr5Y !== null ? finite(cagr5Y) : 'N/A', cagr5Y !== null ? '0.0%' : '@', false],
      [14, 'Initial Lump Sum', finite(initialLump), numFmtCur, false],
      [15, 'Initial Monthly SIP', finite(monthlySip), numFmtCur, false],
      [16, 'Annual Step-Up %', finite(stepDec), '0.0%', false],
      [17, 'Investment Horizon (Years)', horizonYears, '0', false],
      [18, 'Expected Annual CAGR', finite(annualDec), '0.0%', false],
      [19, 'Equivalent Monthly Rate', { formula: 'POWER(1+B18,1/12)-1', result: finite(monthlyDec) }, '0.000%', false],
    ];

    wsS.getCell('A13').value = 'SIP & LUMP-SUM ASSUMPTIONS';
    wsS.getCell('A13').font = { name: 'Calibri', size: 10, bold: true };
    wsS.getCell('A13').fill = hiFill;
    wsS.getCell('B13').fill = hiFill;

    for (const [r, label, val, fmt, bold] of summaryMeta) {
      const ca = wsS.getCell(`A${r}`);
      ca.value = label;
      ca.fill = bold ? hiFill : subFill;
      ca.font = { name: 'Calibri', size: 10, bold };
      ca.border = thinBorder;

      const cb = wsS.getCell(`B${r}`);
      cb.value = val;
      cb.numFmt = fmt;
      cb.fill = bold ? hiFill : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      cb.font = { name: 'Calibri', size: 10, bold };
      cb.border = thinBorder;
    }

    // Sheet 2: Wealth_Projection
    const wsP = wb.addWorksheet('Wealth_Projection');
    wsP.mergeCells('A1:G1');
    wsP.getCell('A1').value = `AXIOM // YEAR-BY-YEAR WEALTH PROJECTION — ${schemeCode}`;
    wsP.getCell('A1').fill = headerFill;
    wsP.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    wsP.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsP.getRow(1).height = 28;

    const projHeaders = [
      'Year',
      'Monthly SIP',
      'Annual Contribution',
      'Cumulative Invested',
      'Projected Corpus',
      'Estimated Returns',
      'Gain %',
    ];
    projHeaders.forEach((h, i) => {
      const cell = wsP.getCell(3, i + 1);
      cell.value = h;
      cell.fill = hiFill;
      cell.font = { name: 'Calibri', size: 10, bold: true };
      cell.border = thinBorder;
      cell.alignment = { horizontal: i === 0 ? 'center' : 'right' };
      wsP.getColumn(i + 1).width = i === 0 ? 10 : 20;
    });

    let simCorpus = Math.max(0, initialLump);
    let simInvested = Math.max(0, initialLump);
    let simSip = Math.max(0, monthlySip);

    for (let yr = 1; yr <= horizonYears; yr++) {
      const rowNum = 3 + yr;
      for (let m = 0; m < 12; m++) {
        simCorpus = (simCorpus + simSip) * (1 + monthlyDec);
        simInvested += simSip;
      }
      const annContrib = simSip * 12;
      const wealthGained = Math.max(0, simCorpus - simInvested);
      const gainPct = simInvested > 0 ? wealthGained / simInvested : 0;

      const sipFormula =
        yr === 1 ? 'Fund_Summary!$B$15' : `B${rowNum - 1}*(1+Fund_Summary!$B$16)`;
      const cumInvFormula =
        yr === 1 ? `Fund_Summary!$B$14+C${rowNum}` : `D${rowNum - 1}+C${rowNum}`;
      const corpusPrevRef = yr === 1 ? 'Fund_Summary!$B$14' : `E${rowNum - 1}`;
      const corpusFormula = `${corpusPrevRef}*(1+Fund_Summary!$B$18)+B${rowNum}*(1+Fund_Summary!$B$19)*((POWER(1+Fund_Summary!$B$19,12)-1)/Fund_Summary!$B$19)`;

      const rowVals: Array<[string | number | { formula: string; result: number }, string]> = [
        [`Year ${yr}`, '@'],
        [{ formula: sipFormula, result: finite(simSip) }, numFmtCur],
        [{ formula: `B${rowNum}*12`, result: finite(annContrib) }, numFmtCur],
        [{ formula: cumInvFormula, result: finite(simInvested) }, numFmtCur],
        [{ formula: corpusFormula, result: finite(simCorpus) }, numFmtCur],
        [{ formula: `MAX(0,E${rowNum}-D${rowNum})`, result: finite(wealthGained) }, numFmtCur],
        [{ formula: `IF(D${rowNum}>0,F${rowNum}/D${rowNum},0)`, result: finite(gainPct) }, '0.0%'],
      ];

      rowVals.forEach(([val, fmt], idx) => {
        const c = wsP.getCell(rowNum, idx + 1);
        c.value = val;
        c.numFmt = fmt;
        c.fill = yr === horizonYears ? hiFill : subFill;
        c.font = { name: 'Calibri', size: 10, bold: yr === horizonYears };
        c.border = thinBorder;
        if (idx === 0) c.alignment = { horizontal: 'center' };
      });

      simSip *= 1 + stepDec;
    }

    const lastRow = 3 + horizonYears;
    wsS.getCell('A21').value = 'PROJECTED MATURITY SUMMARY';
    wsS.getCell('A21').font = { name: 'Calibri', size: 10, bold: true };
    wsS.getCell('A21').fill = hiFill;
    wsS.getCell('B21').fill = hiFill;

    const mfOutputs: Array<[number, string, string, number, string, boolean]> = [
      [22, 'Total Invested Capital', `Wealth_Projection!D${lastRow}`, simInvested, numFmtCur, false],
      [23, 'Projected Final Corpus', `Wealth_Projection!E${lastRow}`, simCorpus, numFmtCur, true],
      [24, 'Estimated Wealth Gained', `MAX(0,B23-B22)`, Math.max(0, simCorpus - simInvested), numFmtCur, true],
      [25, 'Wealth Multiple', `IF(B22>0,B23/B22,1)`, simInvested > 0 ? simCorpus / simInvested : 1, '0.00"x"', false],
    ];
    for (const [r, lbl, formula, result, fmt, bold] of mfOutputs) {
      const ca = wsS.getCell(`A${r}`);
      ca.value = lbl;
      ca.fill = bold ? hiFill : subFill;
      ca.font = { name: 'Calibri', size: 10, bold };
      ca.border = thinBorder;

      const cb = wsS.getCell(`B${r}`);
      cb.value = { formula, result: finite(result) };
      cb.numFmt = fmt;
      cb.fill = bold ? hiFill : subFill;
      cb.font = { name: 'Calibri', size: 10, bold };
      cb.border = thinBorder;
    }

    wsS.getColumn('A').width = 28;
    wsS.getColumn('B').width = 34;
    wsS.getColumn('C').width = 14;
    wsS.getColumn('D').width = 14;

    const out = await wb.xlsx.writeBuffer();
    const safeFile = schemeCode.replace(/[^A-Za-z0-9._-]/g, '_');
    return new Response(out as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${safeFile}_AXIOM_SIP.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (kind === 'crypto') {
    const token = (body.token || {}) as Record<string, unknown>;
    const assumptions = (body.assumptions || {}) as Record<string, unknown>;

    const symbol = String(token.symbol || 'BTC-USD').trim().toUpperCase().slice(0, 24);
    const name = String(token.name || symbol).slice(0, 60);
    const spotPrice = clamp(token.spotPrice, 1e-8, 10_000_000, 100);
    const dayChangePct = clamp(token.dayChangePct, -99, 1000, 0) / 100;
    const marketCap = clamp(token.marketCap, 1_000_000, 100_000_000_000_000, 1_000_000_000);
    const fdv = clamp(token.fdv, marketCap, 100_000_000_000_000, marketCap);
    const circSupply = clamp(token.circulatingSupply, 1, 1_000_000_000_000_000, 1_000_000);
    const maxSupplyRaw =
      typeof token.maxSupply === 'number' && Number.isFinite(token.maxSupply) && token.maxSupply > 0
        ? token.maxSupply
        : null;
    const volume24h = clamp(token.volume24h, 0, 10_000_000_000_000, 0);
    const athPrice = clamp(token.athPrice, spotPrice, 10_000_000, spotPrice);

    const scenario = String(assumptions.scenario || 'base').toUpperCase();
    const targetMcapBn = clamp(assumptions.targetMarketCapUsd, 0.1, 20000, marketCap / 1e9);
    const dilutionPct = clamp(assumptions.supplyDilutionPct, 0, 100, 25);
    const dilutionDec = dilutionPct / 100;

    const lockedSupply =
      maxSupplyRaw !== null && maxSupplyRaw > circSupply ? maxSupplyRaw - circSupply : 0;
    const effectiveSupply =
      lockedSupply > 0
        ? circSupply + lockedSupply * dilutionDec
        : circSupply * (1 + dilutionDec);
    const impliedPrice = (targetMcapBn * 1e9) / effectiveSupply;
    const upsideDec = (impliedPrice - spotPrice) / spotPrice;
    const impliedFdv =
      maxSupplyRaw !== null ? impliedPrice * maxSupplyRaw : impliedPrice * effectiveSupply;
    const undilutedPrice = (targetMcapBn * 1e9) / circSupply;
    const dilutionDragDec = undilutedPrice > 0 ? (impliedPrice - undilutedPrice) / undilutedPrice : 0;
    const priceFmt = spotPrice < 1 ? '$#,##0.0000' : '$#,##0.00';

    const wb = new ExcelJS.Workbook();
    wb.creator = 'AXIOM Institutional Valuation Terminal';
    wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;

    // Sheet 1: Token_Overview
    const wsT = wb.addWorksheet('Token_Overview');
    wsT.mergeCells('A1:D1');
    wsT.getCell('A1').value = `AXIOM // CRYPTO VALUATION & SCENARIO MODEL — ${symbol} (${name})`;
    wsT.getCell('A1').fill = headerFill;
    wsT.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    wsT.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsT.getRow(1).height = 28;

    const overviewRows: Array<[number, string, string | number | { formula: string; result: number }, string, boolean]> = [
      [3, 'Token Symbol', symbol, '@', false],
      [4, 'Token Name', name, '@', false],
      [5, 'Spot Price (USD)', finite(spotPrice), priceFmt, false],
      [6, '24h Change %', finite(dayChangePct), '0.00%', false],
      [7, 'Current Market Cap (USD)', finite(marketCap), '$#,##0', false],
      [8, 'Current FDV (USD)', finite(fdv), '$#,##0', false],
      [9, 'FDV / MCap Ratio', { formula: 'IF(B7>0,B8/B7,1)', result: finite(marketCap > 0 ? fdv / marketCap : 1) }, '0.00"x"', false],
      [10, 'Circulating Supply', finite(circSupply), '#,##0', false],
      [11, 'Max Supply', maxSupplyRaw !== null ? finite(maxSupplyRaw) : 'Uncapped', maxSupplyRaw !== null ? '#,##0' : '@', false],
      [12, '24h Trading Volume (USD)', finite(volume24h), '$#,##0', false],
      [13, 'All-Time High (ATH)', finite(athPrice), priceFmt, false],
      [14, 'ATH Drawdown %', { formula: 'IF(B13>0,(B5-B13)/B13,0)', result: finite(athPrice > 0 ? (spotPrice - athPrice) / athPrice : 0) }, '0.0%', false],
      [16, 'Active Scenario Preset', scenario, '@', false],
      [17, 'Target Market Cap (USD Bn)', finite(targetMcapBn), '$#,##0.0"B"', false],
      [18, lockedSupply > 0 ? 'Locked Supply Unlock %' : 'Net Supply Issuance %', finite(dilutionDec), '0.0%', false],
    ];

    wsT.getCell('A15').value = 'SCENARIO ENGINE ASSUMPTIONS';
    wsT.getCell('A15').font = { name: 'Calibri', size: 10, bold: true };
    wsT.getCell('A15').fill = hiFill;
    wsT.getCell('B15').fill = hiFill;

    for (const [r, lbl, val, fmt, bold] of overviewRows) {
      const ca = wsT.getCell(`A${r}`);
      ca.value = lbl;
      ca.fill = bold ? hiFill : subFill;
      ca.font = { name: 'Calibri', size: 10, bold };
      ca.border = thinBorder;

      const cb = wsT.getCell(`B${r}`);
      cb.value = val;
      cb.numFmt = fmt;
      cb.fill = bold ? hiFill : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      cb.font = { name: 'Calibri', size: 10, bold };
      cb.border = thinBorder;
    }

    const effFormula =
      lockedSupply > 0 ? 'B10+(B11-B10)*B18' : 'B10*(1+B18)';
    const fdvFormula = maxSupplyRaw !== null ? 'B20*B11' : 'B20*B19';

    const impliedRows: Array<[number, string, string, number, string, boolean]> = [
      [19, 'Effective Diluted Supply', effFormula, effectiveSupply, '#,##0', false],
      [20, 'Implied Token Price (USD)', '(B17*1000000000)/B19', impliedPrice, priceFmt, true],
      [21, 'Implied Upside / (Downside)', '(B20-B5)/B5', upsideDec, '0.0%', true],
      [22, 'Implied FDV (USD)', fdvFormula, impliedFdv, '$#,##0', false],
      [23, 'Supply Dilution Price Drag', '(B10/B19)-1', dilutionDragDec, '0.0%', false],
    ];
    for (const [r, lbl, formula, result, fmt, bold] of impliedRows) {
      const ca = wsT.getCell(`A${r}`);
      ca.value = lbl;
      ca.fill = bold ? hiFill : subFill;
      ca.font = { name: 'Calibri', size: 10, bold };
      ca.border = thinBorder;

      const cb = wsT.getCell(`B${r}`);
      cb.value = { formula, result: finite(result) };
      cb.numFmt = fmt;
      cb.fill = bold ? hiFill : subFill;
      cb.font = { name: 'Calibri', size: 10, bold };
      cb.border = thinBorder;
    }

    wsT.getColumn('A').width = 30;
    wsT.getColumn('B').width = 24;

    // Sheet 2: Scenario_Analysis
    const wsC = wb.addWorksheet('Scenario_Analysis');
    wsC.mergeCells('A1:G1');
    wsC.getCell('A1').value = `AXIOM // CRYPTO SCENARIO COMPARISON & SENSITIVITY — ${symbol}`;
    wsC.getCell('A1').fill = headerFill;
    wsC.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    wsC.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsC.getRow(1).height = 28;

    const compHeaders = ['Preset', 'Target MCap ($B)', 'Dilution %', 'Effective Supply', 'Implied Price', 'Upside %'];
    compHeaders.forEach((h, i) => {
      const c = wsC.getCell(3, i + 1);
      c.value = h;
      c.fill = hiFill;
      c.font = { name: 'Calibri', size: 10, bold: true };
      c.border = thinBorder;
      wsC.getColumn(i + 1).width = 18;
    });

    const mcapCurBn = Math.max(0.5, marketCap / 1e9);
    const hasLocked = lockedSupply > 0;
    const presetDefs: Array<[string, number, number]> = [
      ['Conservative', Number(clamp(mcapCurBn * 0.85, 0.5, 15000).toFixed(1)), (hasLocked ? 50 : 8) / 100],
      ['Base', Number(clamp(mcapCurBn * 1.5, 0.5, 15000).toFixed(1)), (hasLocked ? 25 : 5) / 100],
      ['Bull', Number(clamp(mcapCurBn * 2.6, 0.5, 15000).toFixed(1)), (hasLocked ? 15 : 3) / 100],
    ];

    presetDefs.forEach(([label, mBn, dil], idx) => {
      const r = 4 + idx;
      const eff = hasLocked ? circSupply + lockedSupply * dil : circSupply * (1 + dil);
      const imp = (mBn * 1e9) / eff;
      const up = (imp - spotPrice) / spotPrice;

      const c1 = wsC.getCell(`A${r}`);
      c1.value = label;
      const c2 = wsC.getCell(`B${r}`);
      c2.value = mBn;
      c2.numFmt = '$#,##0.0"B"';
      const c3 = wsC.getCell(`C${r}`);
      c3.value = dil;
      c3.numFmt = '0.0%';
      const c4 = wsC.getCell(`D${r}`);
      c4.value = {
        formula: hasLocked
          ? `Token_Overview!$B$10+(Token_Overview!$B$11-Token_Overview!$B$10)*C${r}`
          : `Token_Overview!$B$10*(1+C${r})`,
        result: finite(eff),
      };
      c4.numFmt = '#,##0';
      const c5 = wsC.getCell(`E${r}`);
      c5.value = { formula: `(B${r}*1000000000)/D${r}`, result: finite(imp) };
      c5.numFmt = priceFmt;
      const c6 = wsC.getCell(`F${r}`);
      c6.value = { formula: `(E${r}-Token_Overview!$B$5)/Token_Overview!$B$5`, result: finite(up) };
      c6.numFmt = '0.0%';

      [c1, c2, c3, c4, c5, c6].forEach((cell) => {
        cell.fill = label.toUpperCase() === scenario ? hiFill : subFill;
        cell.font = { name: 'Calibri', size: 10, bold: label.toUpperCase() === scenario };
        cell.border = thinBorder;
      });
    });

    wsC.getCell('A9').value = '5×5 SENSITIVITY: DILUTION % \\ TARGET MARKET CAP ($B)';
    wsC.getCell('A9').font = { name: 'Calibri', size: 10, bold: true };
    wsC.getCell('A10').value = 'Dilution \\ MCap';
    wsC.getCell('A10').fill = hiFill;
    wsC.getCell('A10').font = { name: 'Calibri', size: 10, bold: true };
    wsC.getCell('A10').border = thinBorder;

    const mMults = [0.6, 0.8, 1.0, 1.25, 1.5];
    const mVals = mMults.map((m) => Number(clamp(targetMcapBn * m, 0.1, 20000).toFixed(targetMcapBn < 20 ? 2 : 1)));
    mVals.forEach((mVal, ci) => {
      const col = colLetter(2 + ci);
      const ch = wsC.getCell(`${col}10`);
      ch.value = { formula: `Token_Overview!$B$17*${mMults[ci]}`, result: finite(mVal) };
      ch.numFmt = '$#,##0.0"B"';
      ch.fill = hiFill;
      ch.font = { name: 'Calibri', size: 10, bold: true };
      ch.border = thinBorder;
    });

    const dStart = clamp(Math.round(dilutionPct) - 10, 0, 80);
    for (let ri = 0; ri < 5; ri++) {
      const r = 11 + ri;
      const dVal = (dStart + ri * 5) / 100;
      const rh = wsC.getCell(`A${r}`);
      rh.value = dVal;
      rh.numFmt = '0.0%';
      rh.fill = hiFill;
      rh.font = { name: 'Calibri', size: 10, bold: true };
      rh.border = thinBorder;

      for (let ci = 0; ci < 5; ci++) {
        const col = colLetter(2 + ci);
        const eff = hasLocked ? circSupply + lockedSupply * dVal : circSupply * (1 + dVal);
        const imp = (mVals[ci] * 1e9) / eff;
        const cell = wsC.getCell(`${col}${r}`);
        cell.value = {
          formula: hasLocked
            ? `(${col}$10*1000000000)/(Token_Overview!$B$10+(Token_Overview!$B$11-Token_Overview!$B$10)*$A${r})`
            : `(${col}$10*1000000000)/(Token_Overview!$B$10*(1+$A${r}))`,
          result: finite(imp),
        };
        cell.numFmt = priceFmt;
        cell.fill = ri === 2 && ci === 2 ? hiFill : subFill;
        cell.font = { name: 'Calibri', size: 10, bold: ri === 2 && ci === 2 };
        cell.border = thinBorder;
      }
    }

    const out = await wb.xlsx.writeBuffer();
    const safeSym = symbol.replace(/[^A-Za-z0-9._-]/g, '_');
    return new Response(out as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${safeSym}_AXIOM_CRYPTO.xlsx"`,
        'Cache-Control': 'no-store',
      },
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
  const exitMultiple = clamp(assumptions.exitMultiple, 0.5, 80, isBank ? 2.5 : 14);
  const terminalMethod = assumptions.terminalMethod === 'multiple' ? 'multiple' : 'gordon';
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
    [29, isBank ? 'Exit P/B Multiple' : 'Exit EV/EBITDA Multiple', finite(exitMultiple), '0.0"x"'],
    [30, 'Terminal Method (gordon/multiple)', terminalMethod, '@'],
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
    const lastEbit =
      overrides[`${horizon - 1}:ebit`] !== undefined
        ? Number(overrides[`${horizon - 1}:ebit`])
        : (overrides[`${horizon - 1}:revenue`] !== undefined
            ? Number(overrides[`${horizon - 1}:revenue`])
            : ltmRevenue * Math.pow(1 + revGrowthDec, horizon)) * ebitMarginDec;
    const lastDa =
      overrides[`${horizon - 1}:da`] !== undefined
        ? Number(overrides[`${horizon - 1}:da`])
        : (overrides[`${horizon - 1}:revenue`] !== undefined
            ? Number(overrides[`${horizon - 1}:revenue`])
            : ltmRevenue * Math.pow(1 + revGrowthDec, horizon)) * daDec;
    const tvVal =
      terminalMethod === 'multiple'
        ? Math.max(0, lastEbit + lastDa) * exitMultiple
        : isConvergent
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
        terminalMethod === 'multiple' ? 'Terminal Value (Exit Multiple)' : 'Terminal Value (Gordon Growth)',
        `IF(Assumptions!$B$30="multiple",MAX(0,${lastCol}5+${lastCol}7)*Assumptions!$B$29,IF(Assumptions!$B$14<=Assumptions!$B$20,0,(${lastCol}10*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20)))`,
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
    const pvTerminalExcess =
      terminalMethod === 'multiple'
        ? Math.max(0, exitMultiple * 0.25) * prevEndBv * lastDf
        : isConvergent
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
        `IF(Assumptions!$B$30="multiple",MAX(0,Assumptions!$B$29*0.25)*${lastCol}10*${lastCol}8,IF(Assumptions!$B$14<=Assumptions!$B$20,0,((${lastCol}7*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20))*${lastCol}8))`,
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

  // Helper for inline deterministic DCF evaluation inside export-xlsx fallback/reconciliation
  const evalSimpleEquity = (p: {
    revGrowthDec: number;
    ebitMarginDec: number;
    discountDec: number;
    tgDec: number;
    taxDec: number;
    capexDec: number;
    daDec: number;
    nwcDec: number;
    exitMult: number;
    roeDec: number;
    retDec: number;
  }): { ev: number; eq: number; fv: number; rows: Array<{ rev: number; fcff: number; ebv: number; er: number }> } => {
    const outRows: Array<{ rev: number; fcff: number; ebv: number; er: number }> = [];
    if (!isBank) {
      let prevR = ltmRevenue;
      let pvSum = 0;
      let lastF = 0;
      let lastEbit = 0;
      let lastDa = 0;
      let lastDf = 1;
      for (let y = 1; y <= horizon; y++) {
        const idx = y - 1;
        const r =
          overrides[`${idx}:revenue`] !== undefined && Number.isFinite(Number(overrides[`${idx}:revenue`]))
            ? Math.max(0, Number(overrides[`${idx}:revenue`]))
            : prevR * (1 + p.revGrowthDec);
        const eb =
          overrides[`${idx}:ebit`] !== undefined && Number.isFinite(Number(overrides[`${idx}:ebit`]))
            ? Number(overrides[`${idx}:ebit`])
            : r * p.ebitMarginDec;
        const nop = eb * (1 - p.taxDec);
        const da =
          overrides[`${idx}:da`] !== undefined && Number.isFinite(Number(overrides[`${idx}:da`]))
            ? Number(overrides[`${idx}:da`])
            : r * p.daDec;
        const cap =
          overrides[`${idx}:capex`] !== undefined && Number.isFinite(Number(overrides[`${idx}:capex`]))
            ? Number(overrides[`${idx}:capex`])
            : r * p.capexDec;
        const nwc =
          overrides[`${idx}:nwcChange`] !== undefined && Number.isFinite(Number(overrides[`${idx}:nwcChange`]))
            ? Number(overrides[`${idx}:nwcChange`])
            : (r - prevR) * p.nwcDec;
        const fcff = nop + da - cap - nwc;
        const df = 1 / Math.pow(1 + p.discountDec, y);
        pvSum += fcff * df;
        lastF = fcff;
        lastEbit = eb;
        lastDa = da;
        lastDf = df;
        prevR = r;
        outRows.push({ rev: r, fcff, ebv: 0, er: 0 });
      }
      const tv =
        terminalMethod === 'multiple'
          ? Math.max(0, lastEbit + lastDa) * p.exitMult
          : p.discountDec > p.tgDec
            ? (lastF * (1 + p.tgDec)) / (p.discountDec - p.tgDec)
            : 0;
      const ev = pvSum + tv * lastDf;
      const eq = ev + cash - debt - minority - preferred;
      const fv = Math.max(0, eq / Math.max(dilutedShares, 0.0001));
      return { ev, eq, fv, rows: outRows };
    } else {
      let prevB = currentBookValue;
      let pvSum = 0;
      let lastEr = 0;
      let lastDf = 1;
      for (let y = 1; y <= horizon; y++) {
        const idx = y - 1;
        const bb =
          overrides[`${idx}:bookValue`] !== undefined && Number.isFinite(Number(overrides[`${idx}:bookValue`]))
            ? Math.max(0, Number(overrides[`${idx}:bookValue`]))
            : prevB;
        const ni =
          overrides[`${idx}:netIncome`] !== undefined && Number.isFinite(Number(overrides[`${idx}:netIncome`]))
            ? Number(overrides[`${idx}:netIncome`])
            : bb * p.roeDec;
        const er = ni - bb * p.discountDec;
        const df = 1 / Math.pow(1 + p.discountDec, y);
        pvSum += er * df;
        const eb = bb + ni * p.retDec;
        lastEr = er;
        lastDf = df;
        prevB = eb;
        outRows.push({ rev: 0, fcff: er, ebv: eb, er });
      }
      const tv =
        terminalMethod === 'multiple'
          ? Math.max(0, p.exitMult * 0.25) * prevB
          : p.discountDec > p.tgDec
            ? (lastEr * (1 + p.tgDec)) / (p.discountDec - p.tgDec)
            : 0;
      const eq = currentBookValue + pvSum + tv * lastDf;
      const fv = Math.max(0, eq / Math.max(dilutedShares, 0.0001));
      return { ev: eq, eq, fv, rows: outRows };
    }
  };

  const baseSimple = evalSimpleEquity({
    revGrowthDec,
    ebitMarginDec,
    discountDec: discountRateDec,
    tgDec,
    taxDec,
    capexDec,
    daDec,
    nwcDec,
    exitMult: exitMultiple,
    roeDec,
    retDec: retentionDec,
  });

  // =========================================================================
  // SHEET 4: Reverse DCF
  // =========================================================================
  const wsR = wb.addWorksheet('Reverse DCF');
  wsR.mergeCells(`A1:${lastCol}1`);
  wsR.getCell('A1').value = `AXIOM // REVERSE DCF — MARKET-IMPLIED EXPECTATIONS — ${symbol}`;
  wsR.getCell('A1').fill = headerFill;
  wsR.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsR.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsR.getRow(1).height = 28;
  wsR.getColumn('A').width = 36;

  const revDcfBody = (body.reverseDcf || {}) as Record<string, unknown>;
  const revTargetPrice =
    typeof revDcfBody.targetPrice === 'number' && Number.isFinite(revDcfBody.targetPrice) && revDcfBody.targetPrice > 0
      ? revDcfBody.targetPrice
      : spotPrice;
  const revStatusStr = String(revDcfBody.status || 'solved');
  const solvedRatePctNum =
    typeof revDcfBody.solvedRatePct === 'number' && Number.isFinite(revDcfBody.solvedRatePct)
      ? revDcfBody.solvedRatePct
      : null;

  // Fallback solver if caller did not attach reverseDcf payload
  let solvedDec = solvedRatePctNum !== null ? solvedRatePctNum / 100 : (isBank ? roeDec : revGrowthDec);
  let solvedValid = solvedRatePctNum !== null;
  if (solvedRatePctNum === null && revDcfBody.status === undefined) {
    const minB = isBank ? 0.01 : -0.35;
    const maxB = isBank ? 0.45 : 0.60;
    let lo = minB;
    let hi = maxB;
    const evalR = (r: number) =>
      evalSimpleEquity({
        revGrowthDec: isBank ? revGrowthDec : r,
        ebitMarginDec,
        discountDec: discountRateDec,
        tgDec,
        taxDec,
        capexDec,
        daDec,
        nwcDec,
        exitMult: exitMultiple,
        roeDec: isBank ? r : roeDec,
        retDec: retentionDec,
      }).fv - revTargetPrice;
    const fLo = evalR(lo);
    const fHi = evalR(hi);
    if (fLo * fHi <= 0) {
      let curLo = fLo;
      for (let it = 0; it < 50; it++) {
        const mid = 0.5 * (lo + hi);
        const fMid = evalR(mid);
        if (Math.abs(fMid) < 1e-4) {
          lo = mid;
          hi = mid;
          break;
        }
        if (curLo * fMid <= 0) hi = mid;
        else {
          lo = mid;
          curLo = fMid;
        }
      }
      solvedDec = 0.5 * (lo + hi);
      solvedValid = true;
    }
  }

  const histCagrVal =
    typeof revDcfBody.historicalCagrPct === 'number' && Number.isFinite(revDcfBody.historicalCagrPct)
      ? revDcfBody.historicalCagrPct / 100
      : null;

  const revSolvedEval = evalSimpleEquity({
    revGrowthDec: isBank ? revGrowthDec : solvedDec,
    ebitMarginDec,
    discountDec: discountRateDec,
    tgDec,
    taxDec,
    capexDec,
    daDec,
    nwcDec,
    exitMult: exitMultiple,
    roeDec: isBank ? solvedDec : roeDec,
    retDec: retentionDec,
  });

  const revTermCol = colLetter(horizon + 1);
  const revReconRow = isBank ? 28 : 31;
  const revSummaryRows: Array<[number, string, string | number | { formula: string; result: number | string }, string, boolean]> = [
    [3, 'Target Share Price (Editable)', finite(revTargetPrice), '0.00', false],
    [4, 'Current Spot Price', { formula: 'Assumptions!$B$5', result: finite(spotPrice) }, '0.00', false],
    [5, 'Solver Status', solvedValid ? 'Solved (Unique Root)' : revStatusStr, '@', false],
    [6, isBank ? 'Solved Market-Implied ROE' : 'Solved Market-Implied Revenue Growth', solvedValid ? finite(solvedDec) : 'N/A', solvedValid ? '0.00%' : '@', true],
    [7, isBank ? 'Historical Average ROE' : 'Historical Revenue CAGR', histCagrVal !== null ? finite(histCagrVal) : 'N/A', histCagrVal !== null ? '0.00%' : '@', false],
    [8, isBank ? 'Base Case Target ROE' : 'Base Case Revenue Growth', { formula: isBank ? 'Assumptions!$B$27' : 'Assumptions!$B$15', result: finite(isBank ? roeDec : revGrowthDec) }, '0.00%', false],
    [9, 'Implied vs Base Spread (pp)', { formula: 'IF(ISNUMBER(B6),B6-B8,"N/A")', result: solvedValid ? finite(solvedDec - (isBank ? roeDec : revGrowthDec)) : 'N/A' }, '0.00%', false],
    [10, 'Implied vs Historical Spread (pp)', { formula: 'IF(AND(ISNUMBER(B6),ISNUMBER(B7)),B6-B7,"N/A")', result: solvedValid && histCagrVal !== null ? finite(solvedDec - histCagrVal) : 'N/A' }, '0.00%', false],
    [11, isBank ? `Implied Year-${horizon} Book Value` : `Implied Year-${horizon} Revenue`, { formula: `IF(ISNUMBER(B6),${revTermCol}${isBank ? 23 : 17},"N/A")`, result: solvedValid ? finite(isBank ? revSolvedEval.rows[horizon - 1]?.ebv ?? 0 : revSolvedEval.rows[horizon - 1]?.rev ?? 0) : 'N/A' }, '#,##0.0', false],
    [12, 'Reconstructed Share Price (Formula)', { formula: `IF(ISNUMBER(B6),B${revReconRow},"N/A")`, result: solvedValid ? finite(revSolvedEval.fv) : 'N/A' }, '0.00', true],
    [13, 'Pricing Residual (Reconstructed - Target)', { formula: 'IF(ISNUMBER(B12),B12-B3,"N/A")', result: solvedValid ? finite(revSolvedEval.fv - revTargetPrice) : 'N/A' }, '0.0000', false],
  ];

  for (const [r, lbl, val, fmt, bold] of revSummaryRows) {
    const ca = wsR.getCell(`A${r}`);
    ca.value = lbl;
    ca.fill = bold ? hiFill : subFill;
    ca.font = { name: 'Calibri', size: 10, bold };
    ca.border = thinBorder;

    const cb = wsR.getCell(`B${r}`);
    cb.value = val as ExcelJS.CellValue;
    cb.numFmt = fmt;
    cb.fill = bold ? hiFill : r === 3 || r === 6 ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } } : subFill;
    cb.font = { name: 'Calibri', size: 10, bold };
    cb.border = thinBorder;
    cb.alignment = { horizontal: 'right' };
  }

  wsR.getCell('A15').value = isBank ? 'PRICE RECONCILIATION (RESIDUAL INCOME AT SOLVED ROE)' : 'PRICE RECONCILIATION (FCFF AT SOLVED GROWTH)';
  wsR.getCell('A15').font = { name: 'Calibri', size: 10, bold: true };
  wsR.getCell('A16').value = 'LINE ITEM';
  wsR.getCell('A16').fill = hiFill;
  wsR.getCell('A16').font = { name: 'Calibri', size: 10, bold: true };
  wsR.getCell('A16').border = thinBorder;

  for (let y = 1; y <= horizon; y++) {
    const col = colLetter(y + 1);
    wsR.getColumn(col).width = 15;
    const ch = wsR.getCell(`${col}16`);
    ch.value = `Year ${y}`;
    ch.fill = hiFill;
    ch.font = { name: 'Calibri', size: 10, bold: true };
    ch.border = thinBorder;
    ch.alignment = { horizontal: 'right' };
  }

  if (!isBank) {
    const rLabels: Array<[number, string, boolean]> = [
      [17, 'Implied Revenue', false],
      [18, 'EBIT', false],
      [19, 'NOPAT', false],
      [20, '(+) D&A', false],
      [21, '(-) CapEx', false],
      [22, '(-) dNWC', false],
      [23, 'Unlevered FCFF', true],
      [24, 'Discount Factor', false],
      [25, 'PV of FCFF', true],
    ];
    for (const [r, lbl, bld] of rLabels) {
      const c = wsR.getCell(`A${r}`);
      c.value = lbl;
      c.font = { name: 'Calibri', size: 10, bold: bld };
      c.border = thinBorder;
    }

    let prevR = ltmRevenue;
    let pvExpSum = 0;
    let lastDfR = 1;
    let lastFcffR = 0;
    let lastEbitR = 0;
    let lastDaR = 0;

    for (let y = 1; y <= horizon; y++) {
      const col = colLetter(y + 1);
      const prevCol = colLetter(y);
      const idx = y - 1;
      const revOvr = overrides[`${idx}:revenue`];
      const rVal = revOvr !== undefined && Number.isFinite(Number(revOvr)) ? Math.max(0, Number(revOvr)) : prevR * (1 + solvedDec);
      const ebOvr = overrides[`${idx}:ebit`];
      const ebVal = ebOvr !== undefined && Number.isFinite(Number(ebOvr)) ? Number(ebOvr) : rVal * ebitMarginDec;
      const nopVal = ebVal * (1 - taxDec);
      const daOvr = overrides[`${idx}:da`];
      const dVal = daOvr !== undefined && Number.isFinite(Number(daOvr)) ? Number(daOvr) : rVal * daDec;
      const capOvr = overrides[`${idx}:capex`];
      const cVal = capOvr !== undefined && Number.isFinite(Number(capOvr)) ? Number(capOvr) : rVal * capexDec;
      const nwcOvr = overrides[`${idx}:nwcChange`];
      const nVal = nwcOvr !== undefined && Number.isFinite(Number(nwcOvr)) ? Number(nwcOvr) : (rVal - prevR) * nwcDec;
      const fVal = nopVal + dVal - cVal - nVal;
      const dfVal = 1 / Math.pow(1 + discountRateDec, y);
      const pvVal = fVal * dfVal;
      pvExpSum += pvVal;
      lastDfR = dfVal;
      lastFcffR = fVal;
      lastEbitR = ebVal;
      lastDaR = dVal;
      prevR = rVal;

      wsR.getCell(`${col}17`).value = revOvr !== undefined ? finite(rVal) : { formula: y === 1 ? 'Assumptions!$B$21*(1+$B$6)' : `${prevCol}17*(1+$B$6)`, result: finite(rVal) };
      wsR.getCell(`${col}18`).value = ebOvr !== undefined ? finite(ebVal) : { formula: `${col}17*Assumptions!$B$16`, result: finite(ebVal) };
      wsR.getCell(`${col}19`).value = { formula: `${col}18*(1-Assumptions!$B$13)`, result: finite(nopVal) };
      wsR.getCell(`${col}20`).value = daOvr !== undefined ? finite(dVal) : { formula: `${col}17*Assumptions!$B$17`, result: finite(dVal) };
      wsR.getCell(`${col}21`).value = capOvr !== undefined ? finite(cVal) : { formula: `${col}17*Assumptions!$B$18`, result: finite(cVal) };
      wsR.getCell(`${col}22`).value = nwcOvr !== undefined ? finite(nVal) : { formula: y === 1 ? `(${col}17-Assumptions!$B$21)*Assumptions!$B$19` : `(${col}17-${prevCol}17)*Assumptions!$B$19`, result: finite(nVal) };
      wsR.getCell(`${col}23`).value = { formula: `${col}19+${col}20-${col}21-${col}22`, result: finite(fVal) };
      wsR.getCell(`${col}24`).value = { formula: `1/((1+Assumptions!$B$14)^${y})`, result: finite(dfVal) };
      wsR.getCell(`${col}25`).value = { formula: `${col}23*${col}24`, result: finite(pvVal) };
      for (let rr = 17; rr <= 25; rr++) {
        const cell = wsR.getCell(`${col}${rr}`);
        cell.numFmt = rr === 24 ? '0.000' : '#,##0.0';
        cell.font = { name: 'Calibri', size: 10, bold: rr === 23 || rr === 25 };
        cell.border = thinBorder;
      }
    }

    const tvR = terminalMethod === 'multiple'
      ? Math.max(0, lastEbitR + lastDaR) * exitMultiple
      : discountRateDec > tgDec ? (lastFcffR * (1 + tgDec)) / (discountRateDec - tgDec) : 0;
    const pvTvR = tvR * lastDfR;
    const evR = pvExpSum + pvTvR;
    const eqR = evR + cash - debt - minority - preferred;
    const fvR = Math.max(0, eqR / Math.max(dilutedShares, 0.0001));

    const rBridge: Array<[number, string, string, number, string, boolean]> = [
      [27, 'PV of Explicit FCFF', `SUM(B25:${revTermCol}25)`, pvExpSum, '#,##0.0', false],
      [28, 'PV of Terminal Value', `IF(Assumptions!$B$30="multiple",MAX(0,${revTermCol}18+${revTermCol}20)*Assumptions!$B$29*${revTermCol}24,IF(Assumptions!$B$14<=Assumptions!$B$20,0,((${revTermCol}23*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20))*${revTermCol}24))`, pvTvR, '#,##0.0', false],
      [29, 'Reconstructed Enterprise Value', 'B27+B28', evR, '#,##0.0', true],
      [30, 'Reconstructed Equity Value', 'B29+Assumptions!$B$22-Assumptions!$B$23-Assumptions!$B$24-Assumptions!$B$25', eqR, '#,##0.0', true],
      [31, 'Reconstructed Share Price', 'MAX(0,B30/Assumptions!$B$6)', fvR, '0.00', true],
    ];
    for (const [rr, lbl, formula, resVal, fmt, bld] of rBridge) {
      const ca = wsR.getCell(`A${rr}`);
      ca.value = lbl;
      ca.fill = bld ? hiFill : subFill;
      ca.font = { name: 'Calibri', size: 10, bold: bld };
      ca.border = thinBorder;
      const cb = wsR.getCell(`B${rr}`);
      cb.value = { formula, result: finite(resVal) };
      cb.numFmt = fmt;
      cb.fill = bld ? hiFill : subFill;
      cb.font = { name: 'Calibri', size: 10, bold: bld };
      cb.border = thinBorder;
    }
  } else {
    const rLabels: Array<[number, string, boolean]> = [
      [17, 'Beginning Book Value', false],
      [18, 'Net Income (at Implied ROE)', false],
      [19, 'Equity Charge (Ke)', false],
      [20, 'Excess Return', true],
      [21, 'Discount Factor', false],
      [22, 'PV of Excess Return', true],
      [23, 'Ending Book Value', false],
    ];
    for (const [r, lbl, bld] of rLabels) {
      const c = wsR.getCell(`A${r}`);
      c.value = lbl;
      c.font = { name: 'Calibri', size: 10, bold: bld };
      c.border = thinBorder;
    }
    let prevB = currentBookValue;
    let pvExSum = 0;
    let lastDfR = 1;
    let lastErR = 0;
    for (let y = 1; y <= horizon; y++) {
      const col = colLetter(y + 1);
      const prevCol = colLetter(y);
      const idx = y - 1;
      const bvOvr = overrides[`${idx}:bookValue`];
      const bbVal = bvOvr !== undefined && Number.isFinite(Number(bvOvr)) ? Math.max(0, Number(bvOvr)) : prevB;
      const niOvr = overrides[`${idx}:netIncome`];
      const niVal = niOvr !== undefined && Number.isFinite(Number(niOvr)) ? Number(niOvr) : bbVal * solvedDec;
      const eqC = bbVal * discountRateDec;
      const erVal = niVal - eqC;
      const dfVal = 1 / Math.pow(1 + discountRateDec, y);
      const pvVal = erVal * dfVal;
      const ebVal = bbVal + niVal * retentionDec;
      pvExSum += pvVal;
      lastDfR = dfVal;
      lastErR = erVal;
      prevB = ebVal;

      wsR.getCell(`${col}17`).value = bvOvr !== undefined ? finite(bbVal) : { formula: y === 1 ? 'Assumptions!$B$26' : `${prevCol}23`, result: finite(bbVal) };
      wsR.getCell(`${col}18`).value = niOvr !== undefined ? finite(niVal) : { formula: `${col}17*$B$6`, result: finite(niVal) };
      wsR.getCell(`${col}19`).value = { formula: `${col}17*Assumptions!$B$14`, result: finite(eqC) };
      wsR.getCell(`${col}20`).value = { formula: `${col}18-${col}19`, result: finite(erVal) };
      wsR.getCell(`${col}21`).value = { formula: `1/((1+Assumptions!$B$14)^${y})`, result: finite(dfVal) };
      wsR.getCell(`${col}22`).value = { formula: `${col}20*${col}21`, result: finite(pvVal) };
      wsR.getCell(`${col}23`).value = { formula: `${col}17+${col}18*Assumptions!$B$28`, result: finite(ebVal) };
      for (let rr = 17; rr <= 23; rr++) {
        const cell = wsR.getCell(`${col}${rr}`);
        cell.numFmt = rr === 21 ? '0.000' : '#,##0.0';
        cell.font = { name: 'Calibri', size: 10, bold: rr === 20 || rr === 22 };
        cell.border = thinBorder;
      }
    }
    const pvTvR = terminalMethod === 'multiple'
      ? Math.max(0, exitMultiple * 0.25) * prevB * lastDfR
      : discountRateDec > tgDec ? ((lastErR * (1 + tgDec)) / (discountRateDec - tgDec)) * lastDfR : 0;
    const eqR = currentBookValue + pvExSum + pvTvR;
    const fvR = Math.max(0, eqR / Math.max(dilutedShares, 0.0001));
    const rBridge: Array<[number, string, string, number, string, boolean]> = [
      [25, 'Current Book Value', 'Assumptions!$B$26', currentBookValue, '#,##0.0', false],
      [26, 'PV of Explicit Excess Returns', `SUM(B22:${revTermCol}22)`, pvExSum, '#,##0.0', false],
      [27, 'PV of Terminal Excess Return', `IF(Assumptions!$B$30="multiple",MAX(0,Assumptions!$B$29*0.25)*${revTermCol}23*${revTermCol}21,IF(Assumptions!$B$14<=Assumptions!$B$20,0,((${revTermCol}20*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20))*${revTermCol}21))`, pvTvR, '#,##0.0', false],
      [28, 'Reconstructed Share Price', 'MAX(0,(B25+B26+B27)/Assumptions!$B$6)', fvR, '0.00', true],
    ];
    for (const [rr, lbl, formula, resVal, fmt, bld] of rBridge) {
      const ca = wsR.getCell(`A${rr}`);
      ca.value = lbl;
      ca.fill = bld ? hiFill : subFill;
      ca.font = { name: 'Calibri', size: 10, bold: bld };
      ca.border = thinBorder;
      const cb = wsR.getCell(`B${rr}`);
      cb.value = { formula, result: finite(resVal) };
      cb.numFmt = fmt;
      cb.fill = bld ? hiFill : subFill;
      cb.font = { name: 'Calibri', size: 10, bold: bld };
      cb.border = thinBorder;
    }
  }

  // =========================================================================
  // SHEET 5: Scenarios
  // =========================================================================
  const wsSc = wb.addWorksheet('Scenarios');
  wsSc.mergeCells(`A1:${lastCol}1`);
  wsSc.getCell('A1').value = `AXIOM // SCENARIO ANALYSIS — BEAR / BASE / BULL — ${symbol}`;
  wsSc.getCell('A1').fill = headerFill;
  wsSc.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsSc.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsSc.getRow(1).height = 28;
  wsSc.getColumn('A').width = 34;
  wsSc.getColumn('B').width = 18;
  wsSc.getColumn('C').width = 18;
  wsSc.getColumn('D').width = 18;

  const scenBody = (body.scenarios || {}) as Record<string, unknown>;
  const orderedBody = Array.isArray(scenBody.ordered)
    ? (scenBody.ordered as Array<Record<string, unknown>>)
    : null;

  const buildFallbackScen = (id: 'bear' | 'base' | 'bull') => {
    const mult = id === 'bear' ? -1 : id === 'bull' ? 1 : 0;
    const wShift = id === 'bear' ? 0.01 : id === 'bull' ? -0.0075 : 0;
    const wVal = clamp(discountRateDec + wShift, 0.02, 0.30);
    const tgVal = clamp(tgDec + mult * 0.005, 0, Math.max(0, wVal - 0.005));
    return {
      id,
      label: id === 'bear' ? 'Bear Case' : id === 'bull' ? 'Bull Case' : 'Base Case',
      probability: id === 'base' ? 0.5 : 0.25,
      revGrowthDec: isBank ? revGrowthDec : clamp(revGrowthDec + mult * 0.03, -0.20, 0.45),
      ebitMarginDec: isBank ? ebitMarginDec : clamp(ebitMarginDec + mult * 0.02, 0.01, 0.75),
      discountDec: wVal,
      tgDec: tgVal,
      taxDec: clamp(taxDec - mult * 0.01, 0, 0.55),
      capexDec: isBank ? capexDec : clamp(capexDec - mult * 0.005, 0, 0.45),
      exitMult: clamp(Math.round(exitMultiple * (1 + mult * 0.15) * 2) / 2, isBank ? 0.5 : 2.0, isBank ? 12.0 : 60.0),
      roeDec: isBank ? clamp(roeDec + mult * 0.025, 0.02, 0.45) : roeDec,
      retDec: isBank ? clamp(retentionDec + mult * 0.05, 0.05, 0.95) : retentionDec,
    };
  };

  const scenDefs = (['bear', 'base', 'bull'] as const).map((id) => {
    const found = orderedBody?.find((o) => o.id === id);
    const a = (found?.assumptions || {}) as Record<string, unknown>;
    const fb = buildFallbackScen(id);
    return {
      id,
      label: fb.label,
      probability: found && typeof found.probability === 'number' ? found.probability / 100 : fb.probability,
      revGrowthDec: typeof a.revenueGrowth === 'number' ? a.revenueGrowth / 100 : fb.revGrowthDec,
      ebitMarginDec: typeof a.ebitMargin === 'number' ? a.ebitMargin / 100 : fb.ebitMarginDec,
      discountDec: typeof a.wacc === 'number' ? a.wacc / 100 : fb.discountDec,
      tgDec: typeof a.terminalGrowth === 'number' ? a.terminalGrowth / 100 : fb.tgDec,
      taxDec: typeof a.taxRate === 'number' ? a.taxRate / 100 : fb.taxDec,
      capexDec: typeof a.capexPctRev === 'number' ? a.capexPctRev / 100 : fb.capexDec,
      exitMult: typeof a.exitMultiple === 'number' ? a.exitMultiple : fb.exitMult,
      roeDec: typeof a.roe === 'number' ? a.roe / 100 : fb.roeDec,
      retDec: typeof a.retentionRatio === 'number' ? a.retentionRatio / 100 : fb.retDec,
    };
  });

  wsSc.getCell('A3').value = 'Metric';
  wsSc.getCell('A3').fill = hiFill;
  wsSc.getCell('A3').font = { name: 'Calibri', size: 10, bold: true };
  wsSc.getCell('A3').border = thinBorder;
  scenDefs.forEach((sc, idx) => {
    const col = colLetter(2 + idx);
    const c = wsSc.getCell(`${col}3`);
    c.value = sc.label;
    c.fill = hiFill;
    c.font = { name: 'Calibri', size: 10, bold: true };
    c.border = thinBorder;
    c.alignment = { horizontal: 'right' };
  });

  const scenInputLabels: Array<[number, string, string, (s: typeof scenDefs[0]) => number]> = isBank
    ? [
        [4, 'Return on Equity (ROE)', '0.0%', (s) => s.roeDec],
        [5, 'Retention Ratio', '0.0%', (s) => s.retDec],
        [6, 'Cost of Equity (Ke)', '0.00%', (s) => s.discountDec],
        [7, 'Terminal Growth (g)', '0.00%', (s) => s.tgDec],
        [8, 'Tax Rate', '0.0%', (s) => s.taxDec],
        [9, 'D&A / CapEx (N/A for Banks)', '0.0%', () => 0],
        [10, 'Exit P/B Multiple', '0.0"x"', (s) => s.exitMult],
        [11, 'Probability (%)', '0.0%', (s) => s.probability],
      ]
    : [
        [4, 'Revenue Growth', '0.0%', (s) => s.revGrowthDec],
        [5, 'Operating Margin (EBIT)', '0.0%', (s) => s.ebitMarginDec],
        [6, 'Discount Rate (WACC)', '0.00%', (s) => s.discountDec],
        [7, 'Terminal Growth (g)', '0.00%', (s) => s.tgDec],
        [8, 'Tax Rate', '0.0%', (s) => s.taxDec],
        [9, 'CapEx % of Revenue', '0.0%', (s) => s.capexDec],
        [10, 'Exit EV/EBITDA Multiple', '0.0"x"', (s) => s.exitMult],
        [11, 'Probability (%)', '0.0%', (s) => s.probability],
      ];

  for (const [rr, lbl, fmt, getter] of scenInputLabels) {
    const ca = wsSc.getCell(`A${rr}`);
    ca.value = lbl;
    ca.fill = subFill;
    ca.font = { name: 'Calibri', size: 10, bold: rr === 11 };
    ca.border = thinBorder;
    scenDefs.forEach((sc, idx) => {
      const col = colLetter(2 + idx);
      const cb = wsSc.getCell(`${col}${rr}`);
      cb.value = finite(getter(sc));
      cb.numFmt = fmt;
      cb.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      cb.font = { name: 'Calibri', size: 10, bold: rr === 11 };
      cb.border = thinBorder;
      cb.alignment = { horizontal: 'right' };
    });
  }

  // Scenario Cash Flow Calculation Block (rows 25..31) so Scenario EV/Eq/FV are 100% live formulas
  wsSc.getCell('A24').value = 'SCENARIO VALUATION SCHEDULE (LIVE FORMULAS)';
  wsSc.getCell('A24').font = { name: 'Calibri', size: 10, bold: true };
  for (let y = 1; y <= horizon; y++) {
    const col = colLetter(y + 1);
    const ch = wsSc.getCell(`${col}24`);
    ch.value = `Year ${y}`;
    ch.fill = hiFill;
    ch.font = { name: 'Calibri', size: 10, bold: true };
    ch.border = thinBorder;
    ch.alignment = { horizontal: 'right' };
  }

  const scenComputed = scenDefs.map((sc, scIdx) => {
    const scCol = colLetter(2 + scIdx);
    const pvRow = 25 + scIdx;
    const labelCell = wsSc.getCell(`A${pvRow}`);
    labelCell.value = `${sc.label} — PV of ${isBank ? 'Excess Return' : 'FCFF'}`;
    labelCell.fill = subFill;
    labelCell.font = { name: 'Calibri', size: 10 };
    labelCell.border = thinBorder;

    const evalRes = evalSimpleEquity({
      revGrowthDec: sc.revGrowthDec,
      ebitMarginDec: sc.ebitMarginDec,
      discountDec: sc.discountDec,
      tgDec: sc.tgDec,
      taxDec: sc.taxDec,
      capexDec: sc.capexDec,
      daDec,
      nwcDec,
      exitMult: sc.exitMult,
      roeDec: sc.roeDec,
      retDec: sc.retDec,
    });

    for (let y = 1; y <= horizon; y++) {
      const col = colLetter(y + 1);
      const c = wsSc.getCell(`${col}${pvRow}`);
      const rowData = evalRes.rows[y - 1];
      const df = 1 / Math.pow(1 + sc.discountDec, y);
      const pvVal = (rowData?.fcff ?? 0) * df;

      let formula: string;
      if (!isBank) {
        const revExpr = `Assumptions!$B$21*POWER(1+${scCol}$4,${y})`;
        const prevRevExpr = y === 1 ? 'Assumptions!$B$21' : `Assumptions!$B$21*POWER(1+${scCol}$4,${y - 1})`;
        const fcffExpr = `(${revExpr}*${scCol}$5*(1-${scCol}$8)+${revExpr}*Assumptions!$B$17-${revExpr}*${scCol}$9-(${revExpr}-${prevRevExpr})*Assumptions!$B$19)`;
        formula = `${fcffExpr}/POWER(1+${scCol}$6,${y})`;
      } else {
        const growthRateExpr = `(${scCol}$4*${scCol}$5)`;
        const begBookExpr = `Assumptions!$B$26*POWER(1+${growthRateExpr},${y - 1})`;
        const exRetExpr = `${begBookExpr}*(${scCol}$4-${scCol}$6)`;
        formula = `${exRetExpr}/POWER(1+${scCol}$6,${y})`;
      }

      c.value = { formula, result: finite(pvVal) };
      c.numFmt = '#,##0.0';
      c.font = { name: 'Calibri', size: 10 };
      c.border = thinBorder;
    }

    // Terminal PV formula cell in row 29 + scIdx
    const tvRow = 29 + scIdx;
    wsSc.getCell(`A${tvRow}`).value = `${sc.label} — PV of Terminal Value`;
    wsSc.getCell(`A${tvRow}`).fill = subFill;
    wsSc.getCell(`A${tvRow}`).font = { name: 'Calibri', size: 10 };
    wsSc.getCell(`A${tvRow}`).border = thinBorder;

    const termRevExpr = `Assumptions!$B$21*POWER(1+${scCol}$4,${horizon})`;
    const termPrevRevExpr = `Assumptions!$B$21*POWER(1+${scCol}$4,${horizon - 1})`;
    const termFcffExpr = `(${termRevExpr}*${scCol}$5*(1-${scCol}$8)+${termRevExpr}*Assumptions!$B$17-${termRevExpr}*${scCol}$9-(${termRevExpr}-${termPrevRevExpr})*Assumptions!$B$19)`;
    const termGrowthExpr = `(${scCol}$4*${scCol}$5)`;
    const termBegBookExpr = `Assumptions!$B$26*POWER(1+${termGrowthExpr},${horizon - 1})`;
    const termEndBookExpr = `Assumptions!$B$26*POWER(1+${termGrowthExpr},${horizon})`;
    const termExRetExpr = `${termBegBookExpr}*(${scCol}$4-${scCol}$6)`;

    const pvTvFormula = !isBank
      ? `IF(Assumptions!$B$30="multiple",(MAX(0,${termRevExpr}*(${scCol}$5+Assumptions!$B$17))*${scCol}$10)/POWER(1+${scCol}$6,${horizon}),IF(${scCol}$6<=${scCol}$7,0,(${termFcffExpr}*(1+${scCol}$7)/(${scCol}$6-${scCol}$7))/POWER(1+${scCol}$6,${horizon})))`
      : `IF(Assumptions!$B$30="multiple",(MAX(0,${scCol}$10*0.25)*${termEndBookExpr})/POWER(1+${scCol}$6,${horizon}),IF(${scCol}$6<=${scCol}$7,0,(${termExRetExpr}*(1+${scCol}$7)/(${scCol}$6-${scCol}$7))/POWER(1+${scCol}$6,${horizon})))`;

    const pvTvNum = evalRes.ev - evalRes.rows.reduce((s, r, idx) => s + r.fcff / Math.pow(1 + sc.discountDec, idx + 1), 0) - (isBank ? currentBookValue : 0);
    wsSc.getCell(`B${tvRow}`).value = { formula: pvTvFormula, result: finite(pvTvNum) };
    wsSc.getCell(`B${tvRow}`).numFmt = '#,##0.0';
    wsSc.getCell(`B${tvRow}`).border = thinBorder;

    return { sc, scCol, pvRow, tvRow, evalRes };
  });

  const scenOutRows: Array<[number, string, string, (x: typeof scenComputed[0]) => { formula: string; result: number }]> = [
    [
      13,
      isBank ? 'Book Anchor + PV' : 'Enterprise Value',
      '#,##0.0',
      ({ pvRow, tvRow }) => ({
        formula: isBank
          ? `Assumptions!$B$26+SUM(B${pvRow}:${lastCol}${pvRow})+B${tvRow}`
          : `SUM(B${pvRow}:${lastCol}${pvRow})+B${tvRow}`,
        result: finite(
          scenComputed.find((x) => x.pvRow === pvRow)!.evalRes.ev,
        ),
      }),
    ],
    [
      14,
      'Equity Value',
      '#,##0.0',
      ({ scCol, evalRes }) => ({
        formula: isBank
          ? `${scCol}13`
          : `${scCol}13+Assumptions!$B$22-Assumptions!$B$23-Assumptions!$B$24-Assumptions!$B$25`,
        result: finite(evalRes.eq),
      }),
    ],
    [
      15,
      'Fair Value / Share',
      '0.00',
      ({ scCol, evalRes }) => ({
        formula: `MAX(0,${scCol}14/Assumptions!$B$6)`,
        result: finite(evalRes.fv),
      }),
    ],
    [
      16,
      'Upside / (Downside)',
      '0.0%',
      ({ scCol, evalRes }) => ({
        formula: `(${scCol}15-Assumptions!$B$5)/Assumptions!$B$5`,
        result: finite(spotPrice > 0 ? (evalRes.fv - spotPrice) / spotPrice : 0),
      }),
    ],
  ];

  for (const [rr, lbl, fmt, builder] of scenOutRows) {
    const ca = wsSc.getCell(`A${rr}`);
    ca.value = lbl;
    ca.fill = rr >= 15 ? hiFill : subFill;
    ca.font = { name: 'Calibri', size: 10, bold: rr >= 15 };
    ca.border = thinBorder;

    for (const item of scenComputed) {
      const built = builder(item);
      const cell = wsSc.getCell(`${item.scCol}${rr}`);
      cell.value = { formula: built.formula, result: built.result };
      cell.numFmt = fmt;
      cell.fill = rr >= 15 ? hiFill : subFill;
      cell.font = { name: 'Calibri', size: 10, bold: rr >= 15 };
      cell.border = thinBorder;
    }
  }

  const probSum = scenDefs.reduce((s, x) => s + x.probability, 0);
  const probValid = Math.abs(probSum - 1) < 0.001;
  const pwFv = probValid
    ? scenComputed.reduce((s, x) => s + x.evalRes.fv * x.sc.probability, 0)
    : 0;
  const pwUp = probValid && spotPrice > 0 ? (pwFv - spotPrice) / spotPrice : 0;

  const pwRows: Array<[number, string, string, number | string, string]> = [
    [18, 'Probability Sum Check (Must Equal 100%)', 'SUM(B11:D11)', finite(probSum), '0.0%'],
    [19, 'Probability-Weighted Fair Value', 'IF(ABS(B18-1)<0.001,B15*B11+C15*C11+D15*D11,"Invalid Probabilities")', probValid ? finite(pwFv) : 'Invalid Probabilities', probValid ? '0.00' : '@'],
    [20, 'Current Market Price', 'Assumptions!$B$5', finite(spotPrice), '0.00'],
    [21, 'Expected Upside / (Downside)', 'IF(ISNUMBER(B19),(B19-B20)/B20,"N/A")', probValid ? finite(pwUp) : 'N/A', probValid ? '0.0%' : '@'],
  ];
  for (const [rr, lbl, formula, resVal, fmt] of pwRows) {
    const ca = wsSc.getCell(`A${rr}`);
    ca.value = lbl;
    ca.fill = rr === 19 || rr === 21 ? hiFill : subFill;
    ca.font = { name: 'Calibri', size: 10, bold: rr === 19 || rr === 21 };
    ca.border = thinBorder;
    const cb = wsSc.getCell(`B${rr}`);
    cb.value = { formula, result: resVal };
    cb.numFmt = fmt;
    cb.fill = rr === 19 || rr === 21 ? hiFill : subFill;
    cb.font = { name: 'Calibri', size: 10, bold: rr === 19 || rr === 21 };
    cb.border = thinBorder;
  }

  // =========================================================================
  // SHEET 6: Sensitivity (Configurable Grid + Conditional Formatting)
  // =========================================================================
  const wsSens = wb.addWorksheet('Sensitivity');
  const sensBody = (body.sensitivity || {}) as Record<string, unknown>;
  const sensXAxis = Array.isArray(sensBody.xAxis) && sensBody.xAxis.length >= 3
    ? (sensBody.xAxis as number[])
    : [-2, -1, 0, 1, 2].map((k) => Number((discountRateDec * 100 + k * 0.5).toFixed(2)));
  const sensYAxis = Array.isArray(sensBody.yAxis) && sensBody.yAxis.length >= 3
    ? (sensBody.yAxis as number[])
    : [-2, -1, 0, 1, 2].map((k) => Number((tgDec * 100 + k * 0.5).toFixed(2)));
  const sensXUnit = String(sensBody.xUnit || '%');
  const sensYUnit = String(sensBody.yUnit || '%');
  const sensXLabel = String(sensBody.xLabel || (isBank ? 'Cost of Equity (Ke)' : 'Discount Rate (WACC)'));
  const sensYLabel = String(sensBody.yLabel || 'Terminal Growth Rate (g)');
  const sensCells = Array.isArray(sensBody.cells)
    ? (sensBody.cells as Array<Array<Record<string, unknown>>>)
    : null;
  const sensN = sensXAxis.length;
  const sensEndCol = colLetter(2 + sensN);

  wsSens.mergeCells(`A1:${sensEndCol}1`);
  wsSens.getCell('A1').value = `AXIOM // ${sensN}x${sensN} SENSITIVITY — ${sensYLabel} vs ${sensXLabel} — ${symbol}`;
  wsSens.getCell('A1').fill = headerFill;
  wsSens.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsSens.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsSens.getRow(1).height = 28;
  wsSens.getColumn('A').width = 4;
  wsSens.getColumn('B').width = 28;

  wsSens.getCell('B2').value = String(
    sensBody.summaryText || `Sensitivity grid centered on Base Case (${baseSimple.fv.toFixed(2)}).`,
  );
  wsSens.getCell('B2').font = { name: 'Calibri', size: 10, italic: true };

  wsSens.getCell('B3').value = `${sensYLabel} \\ ${sensXLabel}`;
  wsSens.getCell('B3').fill = hiFill;
  wsSens.getCell('B3').font = { name: 'Calibri', size: 10, bold: true };
  wsSens.getCell('B3').border = thinBorder;

  const halfIdx = Math.floor(sensN / 2);
  for (let c = 0; c < sensN; c++) {
    const col = colLetter(3 + c);
    wsSens.getColumn(col).width = 15;
    const ch = wsSens.getCell(`${col}3`);
    ch.value = sensXUnit === '%' ? finite(sensXAxis[c] / 100) : finite(sensXAxis[c]);
    ch.numFmt = sensXUnit === '%' ? '0.00%' : '0.0"x"';
    ch.fill = hiFill;
    ch.font = { name: 'Calibri', size: 10, bold: true };
    ch.border = thinBorder;
    ch.alignment = { horizontal: 'right' };
  }

  for (let r = 0; r < sensN; r++) {
    const rowNum = 4 + r;
    const rh = wsSens.getCell(`B${rowNum}`);
    rh.value = sensYUnit === '%' ? finite(sensYAxis[r] / 100) : finite(sensYAxis[r]);
    rh.numFmt = sensYUnit === '%' ? '0.00%' : '0.0"x"';
    rh.fill = hiFill;
    rh.font = { name: 'Calibri', size: 10, bold: true };
    rh.border = thinBorder;
    rh.alignment = { horizontal: 'right' };

    for (let c = 0; c < sensN; c++) {
      const col = colLetter(3 + c);
      const cell = wsSens.getCell(`${col}${rowNum}`);
      const preCell = sensCells?.[r]?.[c];
      const isInv = Boolean(preCell?.isInvalid);
      const fvVal = preCell && typeof preCell.fairValue === 'number'
        ? preCell.fairValue
        : baseSimple.fv;

      if (isInv) {
        cell.value = 'N/A';
        cell.numFmt = '@';
        cell.alignment = { horizontal: 'center' };
      } else {
        // When default WACC vs g, provide live cross-sheet formula; otherwise cached precise value
        const cfgObj = (sensBody.config || {}) as Record<string, unknown>;
        const isDefaultWaccTg =
          (!cfgObj.xVar || cfgObj.xVar === 'wacc') &&
          (!cfgObj.yVar || cfgObj.yVar === 'terminalGrowth') &&
          terminalMethod === 'gordon';
        if (isDefaultWaccTg) {
          const formula = !isBank
            ? `IF(${col}$3<=$B${rowNum},"N/A",MAX(0,(NPV(${col}$3,DCF_Model!$B$10:${lastCol}10)+((DCF_Model!$${lastCol}$10*(1+$B${rowNum}))/(${col}$3-$B${rowNum}))/((1+${col}$3)^${horizon})+Assumptions!$B$22-Assumptions!$B$23-Assumptions!$B$24-Assumptions!$B$25)/Assumptions!$B$6))`
            : `IF(${col}$3<=$B${rowNum},"N/A",MAX(0,(Assumptions!$B$26+NPV(${col}$3,DCF_Model!$B$7:${lastCol}7)+((DCF_Model!$${lastCol}$7*(1+$B${rowNum}))/(${col}$3-$B${rowNum}))/((1+${col}$3)^${horizon}))/Assumptions!$B$6))`;
          cell.value = { formula, result: finite(fvVal) };
        } else {
          cell.value = finite(fvVal);
        }
        cell.numFmt = '0.00';
      }
      const isCtr = r === halfIdx && c === halfIdx;
      cell.fill = isCtr ? hiFill : subFill;
      cell.font = { name: 'Calibri', size: 10, bold: isCtr };
      cell.border = thinBorder;
    }
  }

  wsSens.addConditionalFormatting({
    ref: `C4:${sensEndCol}${3 + sensN}`,
    rules: [
      {
        type: 'colorScale',
        priority: 1,
        cfvo: [{ type: 'min' }, { type: 'num', value: finite(spotPrice) }, { type: 'max' }],
        color: [{ argb: 'FFFCA5A5' }, { argb: 'FFFFFFFF' }, { argb: 'FF86EFAC' }],
      },
    ],
  });

  // =========================================================================
  // SHEET 7: Tornado Analysis
  // =========================================================================
  const wsT = wb.addWorksheet('Tornado Analysis');
  wsT.mergeCells('A1:L1');
  wsT.getCell('A1').value = `AXIOM // TORNADO ONE-AT-A-TIME SENSITIVITY ANALYSIS — ${symbol}`;
  wsT.getCell('A1').fill = headerFill;
  wsT.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  wsT.getCell('A1').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  wsT.getRow(1).height = 28;

  const tornadoBody = (body.tornado || {}) as Record<string, unknown>;
  const tornadoBaseFv =
    typeof tornadoBody.baseFairValue === 'number' && Number.isFinite(tornadoBody.baseFairValue)
      ? tornadoBody.baseFairValue
      : baseSimple.fv;

  wsT.getCell('A3').value = 'Base Case Fair Value / Share';
  wsT.getCell('A3').fill = hiFill;
  wsT.getCell('A3').font = { name: 'Calibri', size: 10, bold: true };
  wsT.getCell('A3').border = thinBorder;
  wsT.getCell('B3').value = { formula: 'DCF_Model!$B$24', result: finite(tornadoBaseFv) };
  wsT.getCell('B3').numFmt = '0.00';
  wsT.getCell('B3').fill = hiFill;
  wsT.getCell('B3').font = { name: 'Calibri', size: 10, bold: true };
  wsT.getCell('B3').border = thinBorder;

  const tHeaders = [
    'Rank',
    'Assumption',
    'Base Input',
    'Shock (±)',
    'Low Input',
    'High Input',
    'Fair Value (Low)',
    'Fair Value (High)',
    'Low Impact',
    'High Impact',
    'Valuation Swing',
    'Swing % of Base',
  ];
  tHeaders.forEach((h, idx) => {
    const col = colLetter(1 + idx);
    const cell = wsT.getCell(`${col}5`);
    cell.value = h;
    cell.fill = hiFill;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.border = thinBorder;
    cell.alignment = { horizontal: idx <= 1 ? 'left' : 'right' };
    wsT.getColumn(col).width = idx === 0 ? 7 : idx === 1 ? 26 : 16;
  });

  const tItemsRaw = Array.isArray(tornadoBody.items)
    ? (tornadoBody.items as Array<Record<string, unknown>>)
    : null;

  const tRows: Array<{
    label: string;
    unit: '%' | 'x';
    baseInput: number;
    shock: number;
    lowFv: number | null;
    highFv: number | null;
  }> = tItemsRaw
    ? tItemsRaw.map((item) => ({
        label: String(item.label || 'Variable'),
        unit: item.unit === 'x' ? 'x' : '%',
        baseInput: Number(item.baseInput ?? 0),
        shock: Number(item.shockMagnitude ?? 0),
        lowFv: typeof item.lowValue === 'number' ? item.lowValue : null,
        highFv: typeof item.highValue === 'number' ? item.highValue : null,
      }))
    : [
        {
          label: isBank ? 'Cost of Equity (Ke)' : 'Discount Rate (WACC)',
          unit: '%',
          baseInput: discountRateDec * 100,
          shock: 1.0,
          lowFv: evalSimpleEquity({ revGrowthDec, ebitMarginDec, discountDec: Math.max(0.02, discountRateDec - 0.01), tgDec, taxDec, capexDec, daDec, nwcDec, exitMult: exitMultiple, roeDec, retDec: retentionDec }).fv,
          highFv: evalSimpleEquity({ revGrowthDec, ebitMarginDec, discountDec: Math.min(0.30, discountRateDec + 0.01), tgDec, taxDec, capexDec, daDec, nwcDec, exitMult: exitMultiple, roeDec, retDec: retentionDec }).fv,
        },
        {
          label: isBank ? 'Return on Equity (ROE)' : 'Revenue Growth (CAGR)',
          unit: '%',
          baseInput: (isBank ? roeDec : revGrowthDec) * 100,
          shock: 2.0,
          lowFv: evalSimpleEquity({ revGrowthDec: isBank ? revGrowthDec : revGrowthDec - 0.02, ebitMarginDec, discountDec: discountRateDec, tgDec, taxDec, capexDec, daDec, nwcDec, exitMult: exitMultiple, roeDec: isBank ? Math.max(0.01, roeDec - 0.02) : roeDec, retDec: retentionDec }).fv,
          highFv: evalSimpleEquity({ revGrowthDec: isBank ? revGrowthDec : revGrowthDec + 0.02, ebitMarginDec, discountDec: discountRateDec, tgDec, taxDec, capexDec, daDec, nwcDec, exitMult: exitMultiple, roeDec: isBank ? Math.min(0.45, roeDec + 0.02) : roeDec, retDec: retentionDec }).fv,
        },
      ];

  tRows.forEach((tr, idx) => {
    const r = 6 + idx;
    const isPct = tr.unit === '%';
    const baseVal = isPct ? tr.baseInput / 100 : tr.baseInput;
    const shockVal = isPct ? tr.shock / 100 : tr.shock;
    const lowIn = baseVal - shockVal;
    const highIn = baseVal + shockVal;
    const inFmt = isPct ? '0.00%' : '0.0"x"';

    wsT.getCell(`A${r}`).value = idx + 1;
    wsT.getCell(`A${r}`).alignment = { horizontal: 'center' };
    wsT.getCell(`B${r}`).value = tr.label;
    wsT.getCell(`C${r}`).value = finite(baseVal);
    wsT.getCell(`C${r}`).numFmt = inFmt;
    wsT.getCell(`D${r}`).value = finite(shockVal);
    wsT.getCell(`D${r}`).numFmt = inFmt;
    wsT.getCell(`E${r}`).value = { formula: `C${r}-D${r}`, result: finite(lowIn) };
    wsT.getCell(`E${r}`).numFmt = inFmt;
    wsT.getCell(`F${r}`).value = { formula: `C${r}+D${r}`, result: finite(highIn) };
    wsT.getCell(`F${r}`).numFmt = inFmt;

    if (tr.lowFv !== null) {
      wsT.getCell(`G${r}`).value = finite(tr.lowFv);
      wsT.getCell(`G${r}`).numFmt = '0.00';
      wsT.getCell(`I${r}`).value = { formula: `G${r}-$B$3`, result: finite(tr.lowFv - tornadoBaseFv) };
      wsT.getCell(`I${r}`).numFmt = '+0.00;-0.00;0.00';
    } else {
      wsT.getCell(`G${r}`).value = 'N/A';
      wsT.getCell(`I${r}`).value = 'N/A';
    }

    if (tr.highFv !== null) {
      wsT.getCell(`H${r}`).value = finite(tr.highFv);
      wsT.getCell(`H${r}`).numFmt = '0.00';
      wsT.getCell(`J${r}`).value = { formula: `H${r}-$B$3`, result: finite(tr.highFv - tornadoBaseFv) };
      wsT.getCell(`J${r}`).numFmt = '+0.00;-0.00;0.00';
    } else {
      wsT.getCell(`H${r}`).value = 'N/A';
      wsT.getCell(`J${r}`).value = 'N/A';
    }

    const swingNum =
      tr.lowFv !== null && tr.highFv !== null
        ? Math.abs(tr.highFv - tr.lowFv)
        : tr.lowFv !== null
          ? Math.abs(tr.lowFv - tornadoBaseFv)
          : tr.highFv !== null
            ? Math.abs(tr.highFv - tornadoBaseFv)
            : 0;
    const swingPct = tornadoBaseFv > 0 ? swingNum / tornadoBaseFv : 0;

    wsT.getCell(`K${r}`).value = {
      formula: `IF(AND(ISNUMBER(G${r}),ISNUMBER(H${r})),ABS(H${r}-G${r}),IF(ISNUMBER(G${r}),ABS(G${r}-$B$3),IF(ISNUMBER(H${r}),ABS(H${r}-$B$3),0)))`,
      result: finite(swingNum),
    };
    wsT.getCell(`K${r}`).numFmt = '0.00';
    wsT.getCell(`L${r}`).value = {
      formula: `IF($B$3>0,K${r}/$B$3,0)`,
      result: finite(swingPct),
    };
    wsT.getCell(`L${r}`).numFmt = '0.0%';

    for (let c = 1; c <= 12; c++) {
      const cell = wsT.getCell(r, c);
      cell.fill = idx === 0 ? hiFill : c === 4 ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } } : subFill;
      cell.font = { name: 'Calibri', size: 10, bold: idx === 0 || c === 11 };
      cell.border = thinBorder;
    }
  });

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
