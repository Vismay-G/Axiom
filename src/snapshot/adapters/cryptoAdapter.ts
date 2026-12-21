import { buildCryptoSnapshot } from '../interpretation/cryptoInterpreter';
import type {
  CryptoAssumptions,
  CryptoProfile,
  CryptoValuationResult,
} from '../../types/valuation';
import type { CryptoSnapshotModel } from '../types/snapshot';

export function adaptCryptoToSnapshot(
  token: CryptoProfile,
  assumptions: CryptoAssumptions,
  valuation: CryptoValuationResult,
): CryptoSnapshotModel {
  return buildCryptoSnapshot({
    token,
    assumptions,
    valuation,
  });
}
