import hmac
import os
from fastapi import FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from exporters.excel_dcf import generate_dcf_workbook
from schemas import (
    ExportWorkbookRequest,
    SearchResponse,
    TickerProfileSchema,
    validate_ticker_symbol,
)
from services.market_data import fetch_ticker_profile, search_equities

INTERNAL_PROXY_SECRET = os.getenv("INTERNAL_PROXY_SECRET", "")

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="AXIOM Valuation Engine API",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Internal-Proxy-Secret"],
)


def verify_proxy_secret(x_internal_proxy_secret: str | None) -> None:
    if not INTERNAL_PROXY_SECRET:
        raise HTTPException(
            status_code=403,
            detail="Backend proxy secret is not configured.",
        )
    if not x_internal_proxy_secret or not hmac.compare_digest(
        x_internal_proxy_secret,
        INTERNAL_PROXY_SECRET,
    ):
        raise HTTPException(status_code=403, detail="Forbidden: invalid proxy secret.")


@app.get("/healthz")
def healthz() -> dict:
    return {"status": "ok", "service": "axiom-valuation-engine"}


@app.get("/search", response_model=SearchResponse)
@limiter.limit("60/minute")
def search(
    request: Request,
    q: str = Query(..., min_length=1, max_length=64),
    x_internal_proxy_secret: str | None = Header(default=None),
) -> SearchResponse:
    verify_proxy_secret(x_internal_proxy_secret)
    quotes = search_equities(q)
    return SearchResponse(quotes=quotes)


@app.get("/ticker/{symbol}", response_model=TickerProfileSchema)
@limiter.limit("45/minute")
def get_ticker(
    request: Request,
    symbol: str,
    x_internal_proxy_secret: str | None = Header(default=None),
) -> TickerProfileSchema:
    verify_proxy_secret(x_internal_proxy_secret)
    try:
        clean_symbol = validate_ticker_symbol(symbol)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        profile = fetch_ticker_profile(clean_symbol)
        return TickerProfileSchema(**profile)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Upstream market data error: {exc}") from exc


@app.post("/export/xlsx")
@limiter.limit("12/minute")
def export_xlsx(
    request: Request,
    payload: ExportWorkbookRequest,
    x_internal_proxy_secret: str | None = Header(default=None),
) -> Response:
    verify_proxy_secret(x_internal_proxy_secret)
    xlsx_bytes = generate_dcf_workbook(payload)
    filename = f"{payload.ticker.symbol}_AXIOM_DCF.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
