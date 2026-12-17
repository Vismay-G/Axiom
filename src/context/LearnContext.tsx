import { createContext, useContext } from 'react';
import type {
  DcfAssumptions,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';

export interface LearnContextValue {
  learnMode: boolean;
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  valuation: ValuationResult;
}

export const LearnContext = createContext<LearnContextValue | null>(null);

export function useLearnContext(): LearnContextValue | null {
  return useContext(LearnContext);
}
