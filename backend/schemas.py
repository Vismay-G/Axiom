import re
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

TICKER_REGEX = re.compile(r"^[A-Z0-9.\-^]{1,16}$")


def validate_ticker_symbol(symbol: str) -> str:
    clean = symbol.strip().upper()
    if not re.match(r"^[A-Z0-9.\-]{1,12}$", clean):
        raise ValueError("Invalid ticker symbol format. Allowed: A-Z, 0-9, '.', '-' (1-12 chars).")
    return clean


class SearchQuote(BaseModel):
    symbol: str
    name: str
    exchange: str
    quoteType: str = "EQUITY"


class SearchResponse(BaseModel):
    quotes: List[SearchQuote]


class HistoricalYear(BaseModel):
    year: str
    revenue: float
    ebit: float
    da: float
    capex: float
    nwcChange: float
    netIncome: float
    bookValue: float


class PeerMultiple(BaseModel):
    ticker: str
    name: str
    pe: float
    evEbitda: float
    evSales: float
    pb: Optional[float] = None


class WaccInputsSchema(BaseModel):
    riskFreeRate: float = Field(ge=0.0, le=20.0)
    beta: float = Field(ge=0.1, le=5.0)
    equityRiskPremium: float = Field(ge=0.5, le=15.0)
    preTaxCostOfDebt: float = Field(ge=0.0, le=25.0)
    debtToCapitalWeight: float = Field(ge=0.0, le=95.0)


class DcfAssumptionsSchema(BaseModel):
    revenueGrowth: float = Field(ge=-50.0, le=100.0)
    ebitMargin: float = Field(ge=-50.0, le=90.0)
    taxRate: float = Field(ge=0.0, le=60.0)
    capexPctRev: float = Field(ge=0.0, le=80.0)
    daPctRev: float = Field(ge=0.0, le=50.0)
    nwcPctDeltaRev: float = Field(ge=-50.0, le=50.0)
    terminalGrowth: float = Field(ge=-5.0, le=15.0)
    exitMultiple: float = Field(ge=0.5, le=100.0)
    terminalMethod: Literal["gordon", "multiple"]
    horizonYears: Literal[5, 10]
    roe: float = Field(ge=-50.0, le=200.0)
    retentionRatio: float = Field(ge=0.0, le=100.0)
    useCustomWacc: bool = False
    waccOverride: float = Field(ge=1.0, le=35.0)


class TickerProfileSchema(BaseModel):
    symbol: str
    name: str
    exchange: str
    currency: str
    currencySymbol: str
    unitLabel: Literal["Cr", "M"]
    sector: str
    industry: str
    spotPrice: float = Field(gt=0.0)
    dayChangePct: float
    week52Low: float = Field(ge=0.0)
    week52High: float = Field(ge=0.0)
    dilutedShares: float = Field(gt=0.0)
    cashAndInvestments: float
    totalDebt: float
    minorityInterest: float
    preferredStock: float
    currentBookValue: float
    ltmRevenue: float
    ltmEbit: float
    ltmEbitda: float
    ltmNetIncome: float
    peRatio: float
    evEbitdaRatio: float
    evSalesRatio: float
    pbRatio: float
    sovereignBenchmarkLabel: str
    sovereignBenchmarkYield: float
    historical: List[HistoricalYear]
    peers: List[PeerMultiple]
    defaultAssumptions: DcfAssumptionsSchema
    defaultWacc: WaccInputsSchema
    estimatedFields: List[str] = Field(default_factory=list)
    lastUpdated: Optional[str] = None

    @field_validator("symbol")
    @classmethod
    def check_symbol(cls, v: str) -> str:
        return validate_ticker_symbol(v)


class ExportWorkbookRequest(BaseModel):
    ticker: TickerProfileSchema
    assumptions: DcfAssumptionsSchema
    waccInputs: WaccInputsSchema
    overrides: Dict[str, float] = Field(default_factory=dict)
