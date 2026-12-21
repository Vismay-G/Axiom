import { buildEquitySnapshot } from '../interpretation/equityInterpreter';
import type {
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../../types/valuation';
import type { EquitySnapshotModel } from '../types/snapshot';

export function adaptEquityToSnapshot(
  ticker: TickerProfile,
  valuation: ValuationResult,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides,
): EquitySnapshotModel {
  return buildEquitySnapshot({
    ticker,
    valuation,
    assumptions,
    waccInputs,
    overrides,
  });
}
