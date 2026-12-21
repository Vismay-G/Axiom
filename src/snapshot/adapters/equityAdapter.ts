import { buildEquitySnapshot } from '../interpretation/equityInterpreter';
import type {
  AssetScenarioState,
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  TornadoShockMap,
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
  scenarioState?: AssetScenarioState,
  tornadoShocks?: TornadoShockMap,
): EquitySnapshotModel {
  return buildEquitySnapshot({
    ticker,
    valuation,
    assumptions,
    waccInputs,
    overrides,
    scenarioState,
    tornadoShocks,
  });
}
