import type {
  AxiomWorkspaceBackupV1,
  CustomWatchlist,
  NoteFolder,
  NoteTemplate,
  ResearchNote,
  ResearchProfile,
  SavedValuationModel,
  SmartWatchlist,
  WatchlistInstrumentRef,
  WorkspacePreferences,
  ActivityTimelineEvent,
} from './types';
import { createDefaultWorkspacePrefs } from './layout';

export function buildWorkspaceBackup(data: {
  favorites: WatchlistInstrumentRef[];
  watchlists: CustomWatchlist[];
  smartWatchlists: SmartWatchlist[];
  researchProfiles: ResearchProfile[];
  savedModels: SavedValuationModel[];
  notes: ResearchNote[];
  folders: NoteFolder[];
  customTemplates: NoteTemplate[];
  activityEvents: ActivityTimelineEvent[];
  preferences: WorkspacePreferences;
}): AxiomWorkspaceBackupV1 {
  return {
    schema: 'axiom_workspace_backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
}

export function parseWorkspaceBackup(rawJson: string): AxiomWorkspaceBackupV1 {
  const parsed = JSON.parse(rawJson) as Partial<AxiomWorkspaceBackupV1>;
  if (parsed.schema !== 'axiom_workspace_backup' || parsed.version !== 1) {
    throw new Error('Invalid AXIOM workspace backup file or unsupported schema version.');
  }
  return {
    schema: 'axiom_workspace_backup',
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    watchlists: Array.isArray(parsed.watchlists) ? parsed.watchlists : [],
    smartWatchlists: Array.isArray(parsed.smartWatchlists) ? parsed.smartWatchlists : [],
    researchProfiles: Array.isArray(parsed.researchProfiles) ? parsed.researchProfiles : [],
    savedModels: Array.isArray(parsed.savedModels) ? parsed.savedModels : [],
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    folders: Array.isArray(parsed.folders) ? parsed.folders : [],
    customTemplates: Array.isArray(parsed.customTemplates) ? parsed.customTemplates : [],
    activityEvents: Array.isArray(parsed.activityEvents) ? parsed.activityEvents : [],
    preferences: parsed.preferences ? { ...createDefaultWorkspacePrefs(), ...parsed.preferences } : createDefaultWorkspacePrefs(),
  };
}
