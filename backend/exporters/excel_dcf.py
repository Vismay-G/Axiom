import io
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from schemas import ExportWorkbookRequest


def _is_financial(sector: str, industry: str) -> bool:
    txt = f"{sector} {industry}".lower()
    return any(k in txt for k in ("financial", "bank", "nbfc", "insurance", "credit"))


def generate_dcf_workbook(payload: ExportWorkbookRequest) -> bytes:
    wb = Workbook()

    # Monochrome institutional styling
    header_fill = PatternFill(start_color="121214", end_color="121214", fill_type="solid")
    sub_fill = PatternFill(start_color="F5F5F7", end_color="F5F5F7", fill_type="solid")
    highlight_fill = PatternFill(start_color="E5E5EA", end_color="E5E5EA", fill_type="solid")

    title_font = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
    section_font = Font(name="Calibri", size=10, bold=True, color="1D1D1F")
    label_font = Font(name="Calibri", size=10, color="1D1D1F")
    bold_font = Font(name="Calibri", size=10, bold=True, color="1D1D1F")
    formula_font = Font(name="Calibri", size=10, color="000000")
    input_font = Font(name="Calibri", size=10, bold=True, color="1D1D1F")

    thin = Side(border_style="thin", color="D4D4D8")
    border_box = Border(left=thin, right=thin, top=thin, bottom=thin)

    t = payload.ticker
    a = payload.assumptions
    w = payload.waccInputs
    is_bank = _is_financial(t.sector, t.industry)
    horizon = a.horizonYears

    # =========================================================================
    # SHEET 1: Assumptions
    # =========================================================================
    ws_assump = wb.active
    ws_assump.title = "Assumptions"
    ws_assump.views.sheetView[0].showGridLines = True

    ws_assump.merge_cells("A1:C1")
    ws_assump["A1"] = f"AXIOM // VALUATION ASSUMPTIONS — {t.symbol} ({t.name})"
    ws_assump["A1"].fill = header_fill
    ws_assump["A1"].font = title_font
    ws_assump["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_assump.row_dimensions[1].height = 28

    rows_assump = [
        ("B3", "Ticker Symbol", t.symbol, "@"),
        ("B4", "Currency / Scale", f"{t.currencySymbol} {t.unitLabel}", "@"),
        ("B5", "Spot Price", t.spotPrice, "0.00"),
        ("B6", "Diluted Shares", t.dilutedShares, "#,##0.00"),
        ("B7", "Risk-Free Rate (Rf)", w.riskFreeRate / 100.0, "0.00%"),
        ("B8", "Equity Beta (Beta)", w.beta, "0.00"),
        ("B9", "Equity Risk Premium (ERP)", w.equityRiskPremium / 100.0, "0.00%"),
        ("B10", "Cost of Equity (Ke)", "=B7+B8*B9", "0.00%"),
        ("B11", "Pre-Tax Cost of Debt (Kd)", w.preTaxCostOfDebt / 100.0, "0.00%"),
        ("B12", "Debt / Capital Weight", w.debtToCapitalWeight / 100.0, "0.0%"),
        ("B13", "Effective Tax Rate", a.taxRate / 100.0, "0.0%"),
        (
            "B14",
            "Discount Rate (Ke if Bank else WACC)",
            "=B10" if is_bank else (a.waccOverride / 100.0 if a.useCustomWacc else "=(1-B12)*B10+B12*B11*(1-B13)"),
            "0.00%",
        ),
        ("B15", "Revenue / Asset Growth", a.revenueGrowth / 100.0, "0.0%"),
        ("B16", "Target EBIT Margin", a.ebitMargin / 100.0, "0.0%"),
        ("B17", "D&A % of Revenue", a.daPctRev / 100.0, "0.0%"),
        ("B18", "CapEx % of Revenue", a.capexPctRev / 100.0, "0.0%"),
        ("B19", "dNWC % of dRevenue", a.nwcPctDeltaRev / 100.0, "0.0%"),
        ("B20", "Terminal Growth Rate (g)", a.terminalGrowth / 100.0, "0.00%"),
        ("B21", "Base LTM Revenue", t.ltmRevenue, "#,##0.0"),
        ("B22", "Cash & ST Investments", t.cashAndInvestments, "#,##0.0"),
        ("B23", "Total Debt", t.totalDebt, "#,##0.0"),
        ("B24", "Minority Interest", t.minorityInterest, "#,##0.0"),
        ("B25", "Preferred Stock", t.preferredStock, "#,##0.0"),
        ("B26", "Current Book Value (Banks)", t.currentBookValue, "#,##0.0"),
        ("B27", "Target ROE (Banks)", a.roe / 100.0, "0.0%"),
        ("B28", "Retention Ratio (Banks)", a.retentionRatio / 100.0, "0.0%"),
    ]

    for idx, (cell_ref, label, val, num_fmt) in enumerate(rows_assump, start=3):
        ws_assump[f"A{idx}"] = label
        ws_assump[f"A{idx}"].font = label_font
        ws_assump[f"A{idx}"].fill = sub_fill
        ws_assump[f"A{idx}"].border = border_box

        c = ws_assump[cell_ref]
        c.value = val
        c.number_format = num_fmt
        c.font = formula_font if isinstance(val, str) and val.startswith("=") else input_font
        c.border = border_box
        c.alignment = Alignment(horizontal="right")

    ws_assump.column_dimensions["A"].width = 36
    ws_assump.column_dimensions["B"].width = 22
    ws_assump.column_dimensions["C"].width = 18

    # =========================================================================
    # SHEET 2: DCF_Model (100% live Excel formulas)
    # =========================================================================
    ws_dcf = wb.create_sheet("DCF_Model")
    last_col_letter = get_column_letter(horizon + 1)

    ws_dcf.merge_cells(f"A1:{last_col_letter}1")
    mode_label = "RESIDUAL INCOME / EXCESS RETURN MODEL" if is_bank else "UNLEVERED FCFF DCF MODEL"
    ws_dcf["A1"] = f"AXIOM // {mode_label} — {t.symbol} ({t.currencySymbol} {t.unitLabel})"
    ws_dcf["A1"].fill = header_fill
    ws_dcf["A1"].font = title_font
    ws_dcf["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_dcf.row_dimensions[1].height = 28

    ws_dcf["A3"] = "LINE ITEM"
    ws_dcf["A3"].font = section_font
    ws_dcf["A3"].fill = highlight_fill
    ws_dcf["A3"].border = border_box

    for y in range(1, horizon + 1):
        col = get_column_letter(y + 1)
        cell = ws_dcf[f"{col}3"]
        cell.value = f"Year {y}"
        cell.font = section_font
        cell.fill = highlight_fill
        cell.border = border_box
        cell.alignment = Alignment(horizontal="right")
        ws_dcf.column_dimensions[col].width = 15

    ws_dcf.column_dimensions["A"].width = 32

    if not is_bank:
        line_labels = [
            (4, "Revenue"),
            (5, "EBIT"),
            (6, "NOPAT"),
            (7, "(+) D&A"),
            (8, "(-) CapEx"),
            (9, "(-) dNWC"),
            (10, "Unlevered FCFF"),
            (11, "Discount Factor"),
            (12, "PV of FCFF"),
        ]
        for r_idx, lbl in line_labels:
            ws_dcf[f"A{r_idx}"] = lbl
            ws_dcf[f"A{r_idx}"].font = bold_font if r_idx in (10, 12) else label_font
            ws_dcf[f"A{r_idx}"].border = border_box

        for y in range(1, horizon + 1):
            col = get_column_letter(y + 1)
            prev_col = get_column_letter(y)
            yr_idx = y - 1

            # Revenue
            rev_key = f"{yr_idx}:revenue"
            ws_dcf[f"{col}4"] = (
                payload.overrides[rev_key]
                if rev_key in payload.overrides
                else ("=Assumptions!$B$21*(1+Assumptions!$B$15)" if y == 1 else f"={prev_col}4*(1+Assumptions!$B$15)")
            )
            # EBIT
            ebit_key = f"{yr_idx}:ebit"
            ws_dcf[f"{col}5"] = (
                payload.overrides[ebit_key]
                if ebit_key in payload.overrides
                else f"={col}4*Assumptions!$B$16"
            )
            # NOPAT
            ws_dcf[f"{col}6"] = f"={col}5*(1-Assumptions!$B$13)"
            # D&A
            da_key = f"{yr_idx}:da"
            ws_dcf[f"{col}7"] = (
                payload.overrides[da_key]
                if da_key in payload.overrides
                else f"={col}4*Assumptions!$B$17"
            )
            # CapEx
            cap_key = f"{yr_idx}:capex"
            ws_dcf[f"{col}8"] = (
                payload.overrides[cap_key]
                if cap_key in payload.overrides
                else f"={col}4*Assumptions!$B$18"
            )
            # dNWC
            nwc_key = f"{yr_idx}:nwcChange"
            ws_dcf[f"{col}9"] = (
                payload.overrides[nwc_key]
                if nwc_key in payload.overrides
                else (f"=({col}4-Assumptions!$B$21)*Assumptions!$B$19" if y == 1 else f"=({col}4-{prev_col}4)*Assumptions!$B$19")
            )
            # Unlevered FCFF
            ws_dcf[f"{col}10"] = f"={col}6+{col}7-{col}8-{col}9"
            # Discount Factor
            ws_dcf[f"{col}11"] = f"=1/((1+Assumptions!$B$14)^{y})"
            # PV of FCFF
            ws_dcf[f"{col}12"] = f"={col}10*{col}11"

            for r_idx in range(4, 13):
                c = ws_dcf[f"{col}{r_idx}"]
                c.number_format = "0.000" if r_idx == 11 else "#,##0.0"
                c.font = bold_font if r_idx in (10, 12) else formula_font
                c.border = border_box

        # Valuation Bridge (live formulas)
        bridge_rows = [
            (14, "PV of Explicit FCFF", f"=SUM(B12:{last_col_letter}12)", "#,##0.0"),
            (15, "Terminal Value (Gordon Growth)", f"=({last_col_letter}10*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20)", "#,##0.0"),
            (16, "PV of Terminal Value", f"=B15*{last_col_letter}11", "#,##0.0"),
            (17, "Enterprise Value", "=B14+B16", "#,##0.0"),
            (18, "(+) Cash & ST Investments", "=Assumptions!$B$22", "#,##0.0"),
            (19, "(-) Total Debt", "=Assumptions!$B$23", "#,##0.0"),
            (20, "(-) Minority Interest", "=Assumptions!$B$24", "#,##0.0"),
            (21, "(-) Preferred Stock", "=Assumptions!$B$25", "#,##0.0"),
            (22, "Implied Equity Value", "=B17+B18-B19-B20-B21", "#,##0.0"),
            (23, "Diluted Shares", "=Assumptions!$B$6", "#,##0.00"),
            (24, "Intrinsic Value / Share", "=B22/B23", "0.00"),
            (25, "Implied Upside / (Downside)", "=(B24-Assumptions!$B$5)/Assumptions!$B$5", "0.0%"),
        ]
    else:
        line_labels = [
            (4, "Beginning Book Value"),
            (5, "Net Income"),
            (6, "Equity Charge (Ke)"),
            (7, "Excess Return"),
            (8, "Discount Factor"),
            (9, "PV of Excess Return"),
            (10, "Ending Book Value"),
        ]
        for r_idx, lbl in line_labels:
            ws_dcf[f"A{r_idx}"] = lbl
            ws_dcf[f"A{r_idx}"].font = bold_font if r_idx in (7, 9) else label_font
            ws_dcf[f"A{r_idx}"].border = border_box

        for y in range(1, horizon + 1):
            col = get_column_letter(y + 1)
            prev_col = get_column_letter(y)
            yr_idx = y - 1
            bv_key = f"{yr_idx}:bookValue"
            ni_key = f"{yr_idx}:netIncome"

            ws_dcf[f"{col}4"] = (
                payload.overrides[bv_key]
                if bv_key in payload.overrides
                else ("=Assumptions!$B$26" if y == 1 else f"={prev_col}10")
            )
            ws_dcf[f"{col}5"] = (
                payload.overrides[ni_key]
                if ni_key in payload.overrides
                else f"={col}4*Assumptions!$B$27"
            )
            ws_dcf[f"{col}6"] = f"={col}4*Assumptions!$B$14"
            ws_dcf[f"{col}7"] = f"={col}5-{col}6"
            ws_dcf[f"{col}8"] = f"=1/((1+Assumptions!$B$14)^{y})"
            ws_dcf[f"{col}9"] = f"={col}7*{col}8"
            ws_dcf[f"{col}10"] = f"={col}4+{col}5*Assumptions!$B$28"

            for r_idx in range(4, 11):
                c = ws_dcf[f"{col}{r_idx}"]
                c.number_format = "0.000" if r_idx == 8 else "#,##0.0"
                c.font = bold_font if r_idx in (7, 9) else formula_font
                c.border = border_box

        bridge_rows = [
            (14, "Current Book Value", "=Assumptions!$B$26", "#,##0.0"),
            (15, "PV of Explicit Excess Returns", f"=SUM(B9:{last_col_letter}9)", "#,##0.0"),
            (16, "PV of Terminal Excess Return", f"=(({last_col_letter}7*(1+Assumptions!$B$20))/(Assumptions!$B$14-Assumptions!$B$20))*{last_col_letter}8", "#,##0.0"),
            (17, "Implied Equity Value", "=B14+B15+B16", "#,##0.0"),
            (22, "Implied Equity Value (Ref)", "=B17", "#,##0.0"),
            (23, "Diluted Shares", "=Assumptions!$B$6", "#,##0.00"),
            (24, "Intrinsic Value / Share", "=B17/B23", "0.00"),
            (25, "Implied Upside / (Downside)", "=(B24-Assumptions!$B$5)/Assumptions!$B$5", "0.0%"),
        ]

    for r_idx, lbl, formula, fmt in bridge_rows:
        ws_dcf[f"A{r_idx}"] = lbl
        ws_dcf[f"A{r_idx}"].font = bold_font if r_idx in (17, 22, 24, 25) else label_font
        ws_dcf[f"A{r_idx}"].fill = highlight_fill if r_idx in (22, 24) else sub_fill
        ws_dcf[f"A{r_idx}"].border = border_box

        c = ws_dcf[f"B{r_idx}"]
        c.value = formula
        c.number_format = fmt
        c.font = bold_font if r_idx in (17, 22, 24, 25) else formula_font
        c.fill = highlight_fill if r_idx in (22, 24) else sub_fill
        c.border = border_box

    # =========================================================================
    # SHEET 3: Sensitivity_Matrix (5x5 dynamic cross-sheet formulas)
    # =========================================================================
    ws_sens = wb.create_sheet("Sensitivity_Matrix")
    ws_sens.merge_cells("A1:G1")
    ws_sens["A1"] = f"AXIOM // 5x5 SENSITIVITY MATRIX — {t.symbol}"
    ws_sens["A1"].fill = header_fill
    ws_sens["A1"].font = title_font
    ws_sens["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_sens.row_dimensions[1].height = 28

    ws_sens["B3"] = "Terminal g \\ Discount Rate"
    ws_sens["B3"].font = section_font
    ws_sens["B3"].fill = highlight_fill
    ws_sens["B3"].border = border_box

    # Dynamic WACC/Ke header formulas centered around Assumptions!$B$14
    for c_offset, col_idx in enumerate(range(3, 8)):
        delta = (c_offset - 2) * 0.005
        col_let = get_column_letter(col_idx)
        cell = ws_sens[f"{col_let}3"]
        cell.value = f"=Assumptions!$B$14+({delta})"
        cell.number_format = "0.00%"
        cell.font = bold_font
        cell.fill = highlight_fill
        cell.border = border_box
        ws_sens.column_dimensions[col_let].width = 15

    ws_sens.column_dimensions["A"].width = 6
    ws_sens.column_dimensions["B"].width = 24

    for r_offset, row_idx in enumerate(range(4, 9)):
        delta_tg = (r_offset - 2) * 0.005
        row_hdr = ws_sens[f"B{row_idx}"]
        row_hdr.value = f"=Assumptions!$B$20+({delta_tg})"
        row_hdr.number_format = "0.00%"
        row_hdr.font = bold_font
        row_hdr.fill = highlight_fill
        row_hdr.border = border_box

        for col_idx in range(3, 8):
            col_let = get_column_letter(col_idx)
            cell = ws_sens[f"{col_let}{row_idx}"]
            if not is_bank:
                # Re-discount explicit FCFFs using NPV + Gordon TV for each (WACC, g) cell
                cell.value = (
                    f"=IF({col_let}$3<=$B{row_idx},\"N/A\","
                    f"(NPV({col_let}$3,DCF_Model!$B$10:{last_col_letter}10)"
                    f"+((DCF_Model!${last_col_letter}$10*(1+$B{row_idx}))/({col_let}$3-$B{row_idx}))/((1+{col_let}$3)^{horizon})"
                    f"+Assumptions!$B$22-Assumptions!$B$23-Assumptions!$B$24-Assumptions!$B$25)/Assumptions!$B$6)"
                )
            else:
                cell.value = (
                    f"=IF({col_let}$3<=$B{row_idx},\"N/A\","
                    f"(Assumptions!$B$26+NPV({col_let}$3,DCF_Model!$B$7:{last_col_letter}7)"
                    f"+((DCF_Model!${last_col_letter}$7*(1+$B{row_idx}))/({col_let}$3-$B{row_idx}))/((1+{col_let}$3)^{horizon}))/Assumptions!$B$6)"
                )
            cell.number_format = "0.00"
            cell.font = bold_font if (r_offset == 2 and col_idx == 5) else formula_font
            cell.fill = highlight_fill if (r_offset == 2 and col_idx == 5) else sub_fill
            cell.border = border_box

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()
