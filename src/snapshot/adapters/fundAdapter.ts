import { buildFundSnapshot } from '../interpretation/fundInterpreter';
import type {
  MutualFundProfile,
  SipAssumptions,
  SipProjectionResult,
} from '../../types/valuation';
import type { FundSnapshotModel } from '../types/snapshot';

export function adaptFundToSnapshot(
  fund: MutualFundProfile,
  sip: SipAssumptions,
  projection: SipProjectionResult,
): FundSnapshotModel {
  return buildFundSnapshot({
    fund,
    sip,
    projection,
  });
}
