import json
import math
import os
import sqlite3
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import yfinance as yf

FUNDAMENTALS_TTL_SECONDS = 24 * 60 * 60  # 24 hours
SPOT_TTL_SECONDS = 15 * 60  # 15 minutes

DB_PATH = os.getenv("AXIOM_CACHE_DB", "/tmp/axiom_cache.db" if os.name != "nt" else "axiom_cache.db")
_db_lock = threading.Lock()
_memory_cache: Dict[str, Tuple[float, Any]] = {}


def _init_db() -> None:
    try:
        with _db_lock:
            conn = sqlite3.connect(DB_PATH)
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS kv_cache (
                    key TEXT PRIMARY KEY,
                    expires_at REAL NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.commit()
            conn.close()
    except Exception:
        pass


_init_db()


def _cache_get(key: str) -> Optional[Any]:
    now = time.time()
    mem = _memory_cache.get(key)
    if mem and mem[0] > now:
        return mem[1]

    try:
        with _db_lock:
            conn = sqlite3.connect(DB_PATH)
            cur = conn.execute(
                "SELECT expires_at, payload FROM kv_cache WHERE key = ?",
                (key,),
            )
            row = cur.fetchone()
            conn.close()
        if row and row[0] > now:
            data = json.loads(row[1])
            _memory_cache[key] = (row[0], data)
            return data
    except Exception:
        pass
    return None


def _cache_set(key: str, payload: Any, ttl_seconds: int) -> None:
    expires_at = time.time() + ttl_seconds
    _memory_cache[key] = (expires_at, payload)
    try:
        with _db_lock:
            conn = sqlite3.connect(DB_PATH)
            conn.execute(
                "INSERT OR REPLACE INTO kv_cache (key, expires_at, payload) VALUES (?, ?, ?)",
                (key, expires_at, json.dumps(payload)),
            )
            conn.commit()
            conn.close()
    except Exception:
        pass


def _safe_num(val: Any, default: float = 0.0) -> float:
    try:
        if val is None:
            return default
        num = float(val)
        if math.isnan(num) or math.isinf(num):
            return default
        return num
    except Exception:
        return default


def _currency_meta(currency: str, symbol: str) -> Tuple[str, str, str, float]:
    sym_upper = symbol.upper()
    cur = (currency or "").upper()
    if not cur:
        cur = "INR" if (sym_upper.endswith(".NS") or sym_upper.endswith(".BO")) else "USD"

    if cur == "INR":
        return "INR", "₹", "Cr", 6.85
    if cur == "GBP":
        return "GBP", "£", "M", 4.46
    if cur == "EUR":
        return "EUR", "€", "M", 2.38
    if cur == "JPY":
        return "JPY", "¥", "M", 1.08
    return cur, "$", "M", 4.35


def _benchmark_label(currency: str) -> str:
    return {
        "INR": "IN 10Y",
        "GBP": "UK 10Y",
        "EUR": "DE 10Y",
        "JPY": "JP 10Y",
    }.get(currency, "US 10Y")


def _get_fx_rate(from_currency: str, to_currency: str) -> float:
    src = (from_currency or "").upper()
    dst = (to_currency or "").upper()
    if not src or not dst or src == dst:
        return 1.0

    key = f"fx:{src}{dst}"
    cached = _cache_get(key)
    if cached is not None:
        return float(cached)

    rate = 1.0
    try:
        pair = yf.Ticker(f"{src}{dst}=X")
        val = _safe_num(getattr(pair, "fast_info", {}).get("lastPrice"), default=0.0)
        if val > 0:
            rate = val
    except Exception:
        pass

    _cache_set(key, rate, SPOT_TTL_SECONDS)
    return rate


def _exchange_label(raw_exch: str, symbol: str) -> str:
    upper = symbol.upper()
    if upper.endswith(".NS"):
        return "NSE"
    if upper.endswith(".BO"):
        return "BSE"
    mapping = {
        "NSI": "NSE",
        "BSE": "BSE",
        "NMS": "NASDAQ",
        "NGM": "NASDAQ",
        "NCM": "NASDAQ",
        "NYQ": "NYSE",
        "LSE": "LSE",
        "JPX": "TSE",
    }
    return mapping.get((raw_exch or "").upper(), (raw_exch or "GLOBAL").upper()[:8])


def _extract_row(df: Any, candidates: List[str], col: Any) -> Optional[float]:
    if df is None or getattr(df, "empty", True):
        return None
    idx_map = {str(i).strip().lower(): i for i in df.index}
    for cand in candidates:
        key = cand.lower()
        if key in idx_map:
            val = df.loc[idx_map[key], col]
            num = _safe_num(val, default=float("nan"))
            if not math.isnan(num):
                return num
    return None


def search_equities(query: str) -> List[Dict[str, str]]:
    clean = query.strip()
    if len(clean) < 1:
        return []

    cache_key = f"search:{clean.lower()}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    results: List[Dict[str, str]] = []
    try:
        search_obj = yf.Search(clean, max_results=10)
        quotes = getattr(search_obj, "quotes", None) or []
        for q in quotes:
            sym = str(q.get("symbol") or "").strip().upper()
            if not sym or len(sym) > 12:
                continue
            qtype = str(q.get("quoteType") or "EQUITY").upper()
            if qtype not in {"EQUITY", "ETF"}:
                continue
            name = str(q.get("shortname") or q.get("longname") or sym)
            exch = _exchange_label(str(q.get("exchange") or ""), sym)
            results.append(
                {
                    "symbol": sym,
                    "name": name,
                    "exchange": exch,
                    "quoteType": qtype,
                }
            )
    except Exception:
        results = []

    if results:
        _cache_set(cache_key, results[:10], SPOT_TTL_SECONDS)
    return results[:10]


def fetch_ticker_profile(symbol: str) -> Dict[str, Any]:
    clean = symbol.strip().upper()
    fund_key = f"fundamentals:{clean}"
    spot_key = f"spot:{clean}"

    cached_fund = _cache_get(fund_key)
    cached_spot = _cache_get(spot_key)
    if cached_fund and cached_spot:
        merged = dict(cached_fund)
        merged.update(cached_spot)
        return merged

    ticker = yf.Ticker(clean)
    info: Dict[str, Any] = {}
    try:
        info = ticker.info or {}
    except Exception:
        info = {}

    fast = {}
    try:
        fast = dict(ticker.fast_info) if getattr(ticker, "fast_info", None) else {}
    except Exception:
        fast = {}

    spot_price = _safe_num(
        info.get("currentPrice")
        or info.get("regularMarketPrice")
        or fast.get("lastPrice")
        or fast.get("previousClose"),
        default=0.0,
    )
    if spot_price <= 0:
        try:
            hist = ticker.history(period="5d")
            if not hist.empty:
                spot_price = _safe_num(hist["Close"].iloc[-1], default=0.0)
        except Exception:
            pass

    if spot_price <= 0:
        raise ValueError(f"Ticker '{clean}' returned no valid market price.")

    prev_close = _safe_num(
        info.get("previousClose")
        or info.get("regularMarketPreviousClose")
        or fast.get("previousClose"),
        default=spot_price,
    )
    day_change_pct = (
        ((spot_price - prev_close) / prev_close) * 100.0 if prev_close > 0 else 0.0
    )

    week52_low = _safe_num(
        info.get("fiftyTwoWeekLow") or fast.get("yearLow"),
        default=spot_price * 0.8,
    )
    week52_high = _safe_num(
        info.get("fiftyTwoWeekHigh") or fast.get("yearHigh"),
        default=spot_price * 1.2,
    )

    spot_payload = {
        "spotPrice": round(spot_price, 2),
        "dayChangePct": round(day_change_pct, 2),
        "week52Low": round(min(week52_low, spot_price), 2),
        "week52High": round(max(week52_high, spot_price), 2),
        "lastUpdated": datetime.now(timezone.utc).isoformat(),
    }
    _cache_set(spot_key, spot_payload, SPOT_TTL_SECONDS)

    if cached_fund:
        merged = dict(cached_fund)
        merged.update(spot_payload)
        return merged

    currency, cur_sym, unit_label, rf_default = _currency_meta(
        str(info.get("currency") or ""),
        clean,
    )
    fin_currency = str(info.get("financialCurrency") or currency).upper()
    fx_rate = _get_fx_rate(fin_currency, currency)
    divisor = 1e7 if unit_label == "Cr" else 1e6

    shares_raw = _safe_num(
        info.get("sharesOutstanding") or fast.get("shares"),
        default=0.0,
    )
    if shares_raw <= 0:
        mkt_cap = _safe_num(info.get("marketCap") or fast.get("marketCap"), default=spot_price * 1e8)
        shares_raw = mkt_cap / max(spot_price, 0.01)

    diluted_shares = max(0.01, shares_raw / divisor)

    cash_raw = _safe_num(info.get("totalCash"), default=0.0) * fx_rate
    debt_raw = _safe_num(info.get("totalDebt"), default=0.0) * fx_rate
    book_val_per_share = _safe_num(info.get("bookValue"), default=0.0)
    if book_val_per_share > 0 and fin_currency != currency:
        # yfinance bookValue is often in financialCurrency
        book_val_per_share *= fx_rate
    if book_val_per_share <= 0:
        book_val_per_share = spot_price * 0.35
    current_book_value = max(1.0, book_val_per_share * diluted_shares)

    fin = None
    bs = None
    cf = None
    try:
        fin = ticker.financials
        bs = ticker.balance_sheet
        cf = ticker.cashflow
    except Exception:
        pass

    estimated_fields: List[str] = []
    historical: List[Dict[str, Any]] = []

    if fin is not None and not getattr(fin, "empty", True):
        cols = list(fin.columns)[:5]
        cols.reverse()
        for col in cols:
            yr_label = str(getattr(col, "year", col))[:4]
            rev = _extract_row(fin, ["Total Revenue", "Operating Revenue", "Revenue"], col)
            ebit = _extract_row(fin, ["EBIT", "Operating Income", "Operating Profit"], col)
            ni = _extract_row(fin, ["Net Income", "Net Income Common Stockholders"], col)

            if rev is None or rev <= 0:
                rev = _safe_num(info.get("totalRevenue"), default=spot_price * shares_raw * 0.4)
            if ebit is None:
                ebit = rev * _safe_num(info.get("operatingMargins"), default=0.16)
            if ni is None:
                ni = ebit * 0.72

            da = _extract_row(
                cf,
                ["Depreciation And Amortization", "Depreciation Amortization Depletion", "Depreciation"],
                col,
            )
            if da is None:
                if "da" not in estimated_fields:
                    estimated_fields.append("da")
                da = abs(rev) * 0.035

            capex_raw = _extract_row(cf, ["Capital Expenditure", "Capital Expenditures"], col)
            if capex_raw is None:
                if "capex" not in estimated_fields:
                    estimated_fields.append("capex")
                capex_raw = abs(rev) * 0.045
            capex = abs(capex_raw)

            nwc_raw = _extract_row(cf, ["Change In Working Capital", "Changes In Cash"], col)
            if nwc_raw is None:
                if "nwcChange" not in estimated_fields:
                    estimated_fields.append("nwcChange")
                nwc_raw = abs(rev) * 0.01

            bv_raw = _extract_row(
                bs,
                ["Stockholders Equity", "Total Stockholder Equity", "Common Stock Equity"],
                col,
            )
            bv = bv_raw if bv_raw is not None and bv_raw > 0 else current_book_value * divisor

            historical.append(
                {
                    "year": yr_label,
                    "revenue": round((rev * fx_rate) / divisor, 2),
                    "ebit": round((ebit * fx_rate) / divisor, 2),
                    "da": round((abs(da) * fx_rate) / divisor, 2),
                    "capex": round((capex * fx_rate) / divisor, 2),
                    "nwcChange": round((nwc_raw * fx_rate) / divisor, 2),
                    "netIncome": round((ni * fx_rate) / divisor, 2),
                    "bookValue": round((bv * fx_rate) / divisor, 2),
                }
            )

    if not historical:
        estimated_fields = ["da", "capex", "nwcChange"]
        ltm_rev_raw = _safe_num(info.get("totalRevenue"), default=(spot_price * shares_raw * 0.45) / max(fx_rate, 0.01)) * fx_rate
        op_m = _safe_num(info.get("operatingMargins"), default=0.18)
        ltm_ebit_raw = ltm_rev_raw * op_m
        ltm_ni_raw = _safe_num(info.get("netIncomeToCommon"), default=ltm_ebit_raw * 0.72 / max(fx_rate, 0.01)) * fx_rate
        historical = [
            {
                "year": "LTM",
                "revenue": round(ltm_rev_raw / divisor, 2),
                "ebit": round(ltm_ebit_raw / divisor, 2),
                "da": round((ltm_rev_raw * 0.035) / divisor, 2),
                "capex": round((ltm_rev_raw * 0.045) / divisor, 2),
                "nwcChange": round((ltm_rev_raw * 0.01) / divisor, 2),
                "netIncome": round(ltm_ni_raw / divisor, 2),
                "bookValue": round(current_book_value, 2),
            }
        ]

    latest = historical[-1]
    ltm_rev = max(1.0, latest["revenue"])
    ltm_ebit = latest["ebit"]
    ltm_ebitda = max(ltm_ebit, ltm_ebit + latest["da"])
    ltm_ni = latest["netIncome"]

    minority_raw = 0.0
    if bs is not None and not getattr(bs, "empty", True):
        col0 = bs.columns[0]
        m_val = _extract_row(bs, ["Minority Interest", "Non Controlling Interest"], col0)
        if m_val is not None:
            minority_raw = max(0.0, m_val) * fx_rate

    cash_scaled = cash_raw / divisor
    debt_scaled = debt_raw / divisor
    minority_scaled = minority_raw / divisor

    mkt_cap_scaled = spot_price * diluted_shares
    ev_scaled = max(1.0, mkt_cap_scaled + debt_scaled - cash_scaled)

    raw_pe = _safe_num(info.get("trailingPE"), default=0.0)
    pe_ratio = raw_pe if raw_pe > 0 else (mkt_cap_scaled / max(1.0, ltm_ni))

    if fin_currency != currency:
        # Yahoo Finance enterpriseToEbitda / enterpriseToRevenue mix trading currency EV with financialCurrency denominators
        ev_ebitda = ev_scaled / max(1.0, ltm_ebitda)
        ev_sales = ev_scaled / max(1.0, ltm_rev)
        pb_ratio = mkt_cap_scaled / max(1.0, current_book_value)
    else:
        ev_ebitda = _safe_num(info.get("enterpriseToEbitda"), default=ev_scaled / max(1.0, ltm_ebitda))
        ev_sales = _safe_num(info.get("enterpriseToRevenue"), default=ev_scaled / max(1.0, ltm_rev))
        pb_ratio = _safe_num(info.get("priceToBook"), default=mkt_cap_scaled / max(1.0, current_book_value))

    rev_growth_est = max(-2.0, min(25.0, _safe_num(info.get("revenueGrowth"), default=0.10) * 100.0))
    ebit_margin_est = max(4.0, min(55.0, (ltm_ebit / ltm_rev) * 100.0))
    da_pct = max(0.5, min(25.0, (latest["da"] / ltm_rev) * 100.0))
    capex_pct = max(0.5, min(25.0, (latest["capex"] / ltm_rev) * 100.0))
    roe_est = max(6.0, min(40.0, _safe_num(info.get("returnOnEquity"), default=0.15) * 100.0))

    beta_est = max(0.45, min(2.2, _safe_num(info.get("beta"), default=1.02)))
    debt_weight = min(65.0, max(0.0, (debt_scaled / max(1.0, debt_scaled + mkt_cap_scaled)) * 100.0))
    erp = 5.25 if currency == "INR" else 4.50
    kd = 7.8 if currency == "INR" else 5.0
    tax_rate = 25.0 if currency == "INR" else 20.0

    sector = str(info.get("sector") or "Equities")
    industry = str(info.get("industry") or "General Corporate")

    # Build clean sector peers placeholder scaled around subject multiples
    peers = [
        {
            "ticker": "PEER_1",
            "name": f"{sector} Median High",
            "pe": round(max(6.0, pe_ratio * 1.12), 1),
            "evEbitda": round(max(4.0, ev_ebitda * 1.1), 1),
            "evSales": round(max(0.5, ev_sales * 1.08), 1),
            "pb": round(max(0.8, pb_ratio * 1.15), 2),
        },
        {
            "ticker": "PEER_2",
            "name": f"{sector} Peer Core",
            "pe": round(max(6.0, pe_ratio * 0.94), 1),
            "evEbitda": round(max(4.0, ev_ebitda * 0.92), 1),
            "evSales": round(max(0.5, ev_sales * 0.95), 1),
            "pb": round(max(0.8, pb_ratio * 0.96), 2),
        },
        {
            "ticker": "PEER_3",
            "name": f"{sector} Value Comp",
            "pe": round(max(5.0, pe_ratio * 0.82), 1),
            "evEbitda": round(max(3.5, ev_ebitda * 0.84), 1),
            "evSales": round(max(0.4, ev_sales * 0.82), 1),
            "pb": round(max(0.7, pb_ratio * 0.85), 2),
        },
    ]

    fundamentals_payload: Dict[str, Any] = {
        "symbol": clean,
        "name": str(info.get("shortName") or info.get("longName") or clean),
        "exchange": _exchange_label(str(info.get("exchange") or ""), clean),
        "currency": currency,
        "currencySymbol": cur_sym,
        "unitLabel": unit_label,
        "sector": sector,
        "industry": industry,
        "dilutedShares": round(diluted_shares, 2),
        "cashAndInvestments": round(cash_scaled, 2),
        "totalDebt": round(debt_scaled, 2),
        "minorityInterest": round(minority_scaled, 2),
        "preferredStock": 0.0,
        "currentBookValue": round(current_book_value, 2),
        "ltmRevenue": round(ltm_rev, 2),
        "ltmEbit": round(ltm_ebit, 2),
        "ltmEbitda": round(ltm_ebitda, 2),
        "ltmNetIncome": round(ltm_ni, 2),
        "peRatio": round(max(0.0, min(200.0, pe_ratio)), 1),
        "evEbitdaRatio": round(max(0.0, min(150.0, ev_ebitda)), 1),
        "evSalesRatio": round(max(0.0, min(100.0, ev_sales)), 1),
        "pbRatio": round(max(0.0, min(100.0, pb_ratio)), 2),
        "sovereignBenchmarkLabel": _benchmark_label(currency),
        "sovereignBenchmarkYield": rf_default,
        "historical": historical,
        "peers": peers,
        "estimatedFields": estimated_fields,
        "defaultAssumptions": {
            "revenueGrowth": round(rev_growth_est, 1),
            "ebitMargin": round(ebit_margin_est, 1),
            "taxRate": tax_rate,
            "capexPctRev": round(capex_pct, 1),
            "daPctRev": round(da_pct, 1),
            "nwcPctDeltaRev": 2.0,
            "terminalGrowth": 4.5 if currency == "INR" else 3.5,
            "exitMultiple": round(max(6.0, min(35.0, ev_ebitda)), 1),
            "terminalMethod": "gordon",
            "horizonYears": 10,
            "roe": round(roe_est, 1),
            "retentionRatio": 75.0,
            "useCustomWacc": False,
            "waccOverride": round(rf_default + beta_est * erp, 2),
        },
        "defaultWacc": {
            "riskFreeRate": rf_default,
            "beta": round(beta_est, 2),
            "equityRiskPremium": erp,
            "preTaxCostOfDebt": kd,
            "debtToCapitalWeight": round(debt_weight, 1),
        },
    }

    _cache_set(fund_key, fundamentals_payload, FUNDAMENTALS_TTL_SECONDS)

    merged = dict(fundamentals_payload)
    merged.update(spot_payload)
    return merged
