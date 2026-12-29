import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bold,
  CheckSquare,
  Copy,
  Download,
  FilePlus2,
  Heading2,
  History,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pin,
  Printer,
  Quote,
  RotateCcw,
  Search,
  Star,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  Redo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILT_IN_NOTE_TEMPLATES,
  noteToMarkdown,
  sanitizeNoteHtml,
  searchNotes,
} from '../../workspace/notes';
import { downloadTextFile } from '../../workspace/tableUtils';
import {
  DEFAULT_RESEARCH_STATUSES,
  type NoteColorLabel,
  type NoteFolder,
  type NoteTemplate,
  type ResearchNote,
  type ResearchProfile,
} from '../../workspace/types';

export interface AvailableInstrumentOption {
  id: string;
  symbol: string;
  name: string;
  priceText: string;
  extraText?: string;
  sourceLabel: string;
}

interface NotesWorkspaceProps {
  notes: ResearchNote[];
  folders: NoteFolder[];
  customTemplates: NoteTemplate[];
  activeFilter: { kind: string; value?: string };
  selectedNoteId: string | null;
  onSelectNoteId: (id: string | null) => void;
  conflictNoteId: string | null;
  onClearConflict: () => void;
  availableInstruments: AvailableInstrumentOption[];
  researchProfiles: ResearchProfile[];
  customStatuses: string[];
  onCreateNote: (params?: { title?: string; template?: NoteTemplate; folderId?: string | null }) => ResearchNote;
  onUpdateNote: (id: string, patch: Partial<ResearchNote>, forceRevision?: boolean) => void;
  onDuplicateNote: (id: string) => ResearchNote | null;
  onRestoreRevision: (noteId: string, revId: string) => void;
  onTrashNote: (id: string) => void;
  onRestoreTrashedNote: (id: string) => void;
  onDeletePermanently: (id: string) => void;
  onUpdateResearchStatus: (instrumentId: string, status: string) => void;
  onOpenInstrument: (instrumentId: string) => void;
  onSaveCustomTemplate: (tpl: Omit<NoteTemplate, 'id' | 'isBuiltIn'>) => void;
}

const COLOR_DOT: Record<NoteColorLabel, string> = {
  none: 'transparent',
  slate: '#71717a',
  emerald: '#15803d',
  amber: '#b45309',
  rose: '#dc2626',
};

export function NotesWorkspace({
  notes,
  folders,
  customTemplates,
  activeFilter,
  selectedNoteId,
  onSelectNoteId,
  conflictNoteId,
  onClearConflict,
  availableInstruments,
  researchProfiles,
  customStatuses,
  onCreateNote,
  onUpdateNote,
  onDuplicateNote,
  onRestoreRevision,
  onTrashNote,
  onRestoreTrashedNote,
  onDeletePermanently,
  onUpdateResearchStatus,
  onOpenInstrument,
  onSaveCustomTemplate,
}: NotesWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showSnapshotPicker, setShowSnapshotPicker] = useState(false);
  const [showMentionPicker, setShowMentionPicker] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [tagDraft, setTagDraft] = useState('');
  const [linkDraft, setLinkDraft] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ noteId: string; html: string } | null>(null);
  const onUpdateNoteRef = useRef(onUpdateNote);
  onUpdateNoteRef.current = onUpdateNote;

  const flushPendingSave = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (pending) {
      pendingSaveRef.current = null;
      onUpdateNoteRef.current(pending.noteId, { html: pending.html });
      setSaveState('saved');
    }
  };

  const cancelPendingSave = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = null;
    setSaveState('saved');
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    const onUnload = () => flushPendingSave();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      flushPendingSave();
    };
  }, []);

  const isBoardView = activeFilter.kind === 'board';

  const filteredNotes = useMemo(
    () =>
      searchNotes(notes, searchQuery, {
        includeTrashed: activeFilter.kind === 'trash',
        includeArchived: activeFilter.kind === 'archived',
        onlyFavorites: activeFilter.kind === 'favorites',
        folderId: activeFilter.kind === 'folder' ? activeFilter.value : undefined,
        tag: activeFilter.kind === 'tag' ? activeFilter.value : undefined,
      }),
    [activeFilter.kind, activeFilter.value, notes, searchQuery],
  );

  const activeNote = useMemo(
    () =>
      notes.find((n) => n.id === selectedNoteId) ||
      filteredNotes[0] ||
      null,
    [filteredNotes, notes, selectedNoteId],
  );

  // Flush pending autosave and sync editor DOM when switching active note
  useEffect(() => {
    if (!activeNote) {
      cancelPendingSave();
      return;
    }
    if (!editorRef.current) return;
    if (editorRef.current.dataset.noteId !== activeNote.id) {
      flushPendingSave();
      editorRef.current.innerHTML = sanitizeNoteHtml(activeNote.html);
      editorRef.current.dataset.noteId = activeNote.id;
    }
  }, [activeNote]);

  const scheduleAutosave = (noteId: string, html: string) => {
    setSaveState('saving');
    pendingSaveRef.current = { noteId, html };
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      flushPendingSave();
    }, 350);
  };

  const exec = (cmd: string, value?: string) => {
    if (!editorRef.current || !activeNote) return;
    editorRef.current.focus();
    try {
      document.execCommand(cmd, false, value);
      scheduleAutosave(activeNote.id, editorRef.current.innerHTML);
    } catch {
      // Ignore unsupported command
    }
  };

  const insertHtml = (snippet: string) => {
    if (!editorRef.current || !activeNote) return;
    editorRef.current.focus();
    try {
      document.execCommand('insertHTML', false, snippet);
    } catch {
      editorRef.current.innerHTML += snippet;
    }
    scheduleAutosave(activeNote.id, editorRef.current.innerHTML);
  };

  const allStatuses = useMemo(
    () => Array.from(new Set([...DEFAULT_RESEARCH_STATUSES, ...customStatuses])),
    [customStatuses],
  );

  if (isBoardView) {
    return (
      <div className="h-full overflow-auto p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-[var(--ink-primary)]">Research board</h1>
            <p className="text-[12px] text-[var(--ink-muted)]">Organize tracked securities by personal research status. Use arrows or drag between columns.</p>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-4">
          {allStatuses.map((status, colIdx) => {
            const items = researchProfiles.filter((p) => p.status === status);
            return (
              <div
                key={status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const instId = e.dataTransfer.getData('text/plain');
                  if (instId) onUpdateResearchStatus(instId, status);
                }}
                className="w-[248px] shrink-0 rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-sidebar)] p-2"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[12px] font-semibold text-[var(--ink-primary)]">{status}</span>
                  <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">{items.length}</span>
                </div>
                <div className="space-y-1.5">
                  {items.length === 0 ? (
                    <div className="rounded-[6px] border border-dashed border-[var(--border-hairline)] p-3 text-center text-[11px] text-[var(--ink-muted)]">
                      Empty
                    </div>
                  ) : (
                    items.map((p) => (
                      <div
                        key={p.instrumentId}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', p.instrumentId)}
                        className="rounded-[6px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-2.5 text-[12px]"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenInstrument(p.instrumentId)}
                          className="font-mono font-semibold text-[var(--ink-primary)] hover:underline"
                        >
                          {p.symbol}
                        </button>
                        <div className="truncate text-[11px] text-[var(--ink-muted)]">{p.name}</div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                            {p.conviction ? `Conviction ${p.conviction}/5` : 'No rating'}
                          </span>
                          <div className="flex gap-1">
                            {colIdx > 0 ? (
                              <button
                                type="button"
                                aria-label={`Move ${p.symbol} left`}
                                onClick={() => onUpdateResearchStatus(p.instrumentId, allStatuses[colIdx - 1])}
                                className="axiom-icon-btn h-5 w-5"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                            ) : null}
                            {colIdx < allStatuses.length - 1 ? (
                              <button
                                type="button"
                                aria-label={`Move ${p.symbol} right`}
                                onClick={() => onUpdateResearchStatus(p.instrumentId, allStatuses[colIdx + 1])}
                                className="axiom-icon-btn h-5 w-5"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const allTemplates = [...BUILT_IN_NOTE_TEMPLATES, ...customTemplates];

  return (
    <div className="grid h-full min-h-[calc(100vh-2rem)] grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* Note List Column */}
      <div className="flex max-h-[210px] min-h-0 flex-col border-b border-[var(--border-divider)] bg-[var(--bg-sidebar)] lg:max-h-none lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-1.5 border-b border-[var(--border-divider)] p-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              className="h-8 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] pl-7 pr-2 text-[12px] outline-none focus:border-[var(--border-strong)]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const created = onCreateNote({
                folderId: activeFilter.kind === 'folder' ? activeFilter.value || null : null,
              });
              onSelectNoteId(created.id);
            }}
            title="New note"
            aria-label="New note"
            className="axiom-btn axiom-btn-primary h-8 px-2"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 divide-y divide-[var(--border-divider)] overflow-y-auto">
          {filteredNotes.length === 0 ? (
            <div className="p-4 text-center text-[12px] text-[var(--ink-muted)]">
              <p>No notes found.</p>
            </div>
          ) : (
            filteredNotes.map((n) => {
              const active = activeNote?.id === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    flushPendingSave();
                    onSelectNoteId(n.id);
                    setShowHistory(false);
                  }}
                  className={`block w-full px-3 py-2.5 text-left transition-colors ${
                    active ? 'bg-[var(--bg-selected)]' : 'hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {n.colorLabel !== 'none' ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: COLOR_DOT[n.colorLabel] }}
                        />
                      ) : null}
                      <span className="truncate text-[12.5px] font-semibold text-[var(--ink-primary)]">
                        {n.title || 'Untitled Note'}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {n.pinned ? <Pin className="h-3 w-3 text-[var(--ink-muted)]" /> : null}
                      {n.favorite ? <Star className="h-3 w-3 fill-[#d97706] stroke-[#b45309]" /> : null}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                    {n.plainText || 'Empty note'}
                  </p>
                  <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[var(--ink-muted)]">
                    <span>{n.updatedAt.slice(0, 10)}</span>
                    {n.mentionedSymbols.length > 0 ? (
                      <span className="truncate pl-2">{n.mentionedSymbols.slice(0, 2).map((s) => `$${s}`).join(' ')}</span>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Editor Column */}
      <div className="flex min-h-0 flex-col bg-[var(--bg-panel)]">
        {!activeNote ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">Personal Research Notebook</h2>
            <p className="mt-1 max-w-md text-[12.5px] text-[var(--ink-muted)]">
              Capture investment theses, earnings reviews, DCF rationale, and financial snapshots locally.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {allTemplates.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    const created = onCreateNote({ template: tpl });
                    onSelectNoteId(created.id);
                  }}
                  className="axiom-btn axiom-btn-secondary"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {conflictNoteId === activeNote.id ? (
              <div className="flex items-center justify-between border-b border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-1.5 text-[11.5px] text-[var(--warn-ink)]">
                <span>This note was updated in another browser tab. Reloaded latest version.</span>
                <button type="button" onClick={onClearConflict} className="underline">Dismiss</button>
              </div>
            ) : null}

            {/* Top Note Controls */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] px-4 py-2">
              <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                <span>{saveState === 'saving' ? 'Saving...' : 'Saved locally'}</span>
                <span>·</span>
                <span className="font-mono">{activeNote.updatedAt.slice(0, 16).replace('T', ' ')}</span>
                <select
                  value={activeNote.folderId || ''}
                  onChange={(e) => onUpdateNote(activeNote.id, { folderId: e.target.value || null })}
                  className="h-6 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-[11px] text-[var(--ink-primary)]"
                >
                  <option value="">No folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  {(['none', 'slate', 'emerald', 'amber', 'rose'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      title={`Color label: ${c}`}
                      onClick={() => onUpdateNote(activeNote.id, { colorLabel: c })}
                      className={`h-3.5 w-3.5 rounded-full border ${
                        activeNote.colorLabel === c ? 'border-[var(--ink-primary)] scale-110' : 'border-[var(--border-strong)]'
                      }`}
                      style={{ backgroundColor: c === 'none' ? 'var(--bg-surface)' : COLOR_DOT[c] }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateNote(activeNote.id, { pinned: !activeNote.pinned })}
                  title="Pin note"
                  className={`axiom-icon-btn h-7 w-7 ${activeNote.pinned ? 'bg-[var(--bg-selected)] text-[var(--ink-primary)]' : ''}`}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateNote(activeNote.id, { favorite: !activeNote.favorite })}
                  title="Favorite note"
                  className="axiom-icon-btn h-7 w-7"
                >
                  <Star className="h-3.5 w-3.5" fill={activeNote.favorite ? '#d97706' : 'none'} stroke={activeNote.favorite ? '#b45309' : 'currentColor'} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistory((p) => !p)}
                  title="Revision history"
                  className={`axiom-icon-btn h-7 w-7 ${showHistory ? 'bg-[var(--bg-selected)] text-[var(--ink-primary)]' : ''}`}
                >
                  <History className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const copy = onDuplicateNote(activeNote.id);
                    if (copy) onSelectNoteId(copy.id);
                  }}
                  title="Duplicate note"
                  className="axiom-icon-btn h-7 w-7"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveCustomTemplate({
                      name: `${activeNote.title} Template`,
                      description: 'Saved from your note.',
                      category: 'Custom',
                      defaultTitle: activeNote.title,
                      html: activeNote.html,
                      tags: activeNote.tags,
                    })
                  }
                  title="Save as reusable template"
                  className="axiom-btn axiom-btn-ghost h-7 px-2 text-[11px]"
                >
                  +Tpl
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${activeNote.title.replace(/[^a-z0-9-_]/gi, '_') || 'note'}.md`, noteToMarkdown(activeNote), 'text/markdown;charset=utf-8')}
                  title="Export Markdown"
                  className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
                >
                  <Download className="h-3 w-3" /> MD
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${activeNote.title.replace(/[^a-z0-9-_]/gi, '_') || 'note'}.txt`, `${activeNote.title}\n\n${activeNote.plainText}`)}
                  title="Export Plain Text"
                  className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
                >
                  TXT
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="Export / Print PDF"
                  className="axiom-icon-btn h-7 w-7 border border-[var(--border-hairline)]"
                >
                  <Printer className="h-3.5 w-3.5" />
                </button>
                {activeNote.trashedAt ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onRestoreTrashedNote(activeNote.id)}
                      className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePermanently(activeNote.id);
                        onSelectNoteId(null);
                      }}
                      className="axiom-btn axiom-btn-danger h-7 px-2 text-[11px]"
                    >
                      Delete forever
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onUpdateNote(activeNote.id, { archived: !activeNote.archived })}
                      title={activeNote.archived ? 'Unarchive' : 'Archive'}
                      className="axiom-icon-btn h-7 w-7"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onTrashNote(activeNote.id)}
                      title="Move to trash"
                      className="axiom-icon-btn h-7 w-7 text-[var(--neg-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Formatting Toolbar */}
            <div className="no-print flex flex-wrap items-center gap-0.5 border-b border-[var(--border-divider)] bg-[var(--bg-surface)] px-3 py-1.5">
              {[
                { icon: Heading2, label: 'Heading', onClick: () => exec('formatBlock', 'h2') },
                { icon: Bold, label: 'Bold', onClick: () => exec('bold') },
                { icon: Italic, label: 'Italic', onClick: () => exec('italic') },
                { icon: Underline, label: 'Underline', onClick: () => exec('underline') },
                { icon: Strikethrough, label: 'Strikethrough', onClick: () => exec('strikeThrough') },
                { icon: List, label: 'Bullet list', onClick: () => exec('insertUnorderedList') },
                { icon: ListOrdered, label: 'Numbered list', onClick: () => exec('insertOrderedList') },
                { icon: CheckSquare, label: 'Checklist', onClick: () => insertHtml('<div><label><input type="checkbox" /> Task item</label></div>') },
                { icon: Quote, label: 'Blockquote', onClick: () => exec('formatBlock', 'blockquote') },
                { icon: Minus, label: 'Divider', onClick: () => exec('insertHorizontalRule') },
                { icon: Table2, label: 'Table', onClick: () => insertHtml('<table><thead><tr><th>Metric</th><th>Value</th><th>Notes</th></tr></thead><tbody><tr><td></td><td></td><td></td></tr></tbody></table><p></p>') },
                { icon: Link2, label: 'Hyperlink', onClick: () => {
                  const url = window.prompt('Enter https:// URL');
                  if (url && /^https?:\/\//i.test(url)) exec('createLink', url);
                } },
                { icon: Undo2, label: 'Undo', onClick: () => exec('undo') },
                { icon: Redo2, label: 'Redo', onClick: () => exec('redo') },
              ].map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.label}
                    type="button"
                    onClick={b.onClick}
                    title={b.label}
                    aria-label={b.label}
                    className="axiom-icon-btn h-7 w-7"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}

              <span className="mx-1 h-4 w-px bg-[var(--border-divider)]" />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMentionPicker((p) => !p)}
                  className="axiom-btn axiom-btn-secondary h-7 px-2 font-mono text-[11px]"
                >
                  $ Mention
                </button>
                {showMentionPicker ? (
                  <div className="absolute left-0 top-8 z-30 max-h-56 w-56 overflow-y-auto rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-lg">
                    {availableInstruments.map((inst) => (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => {
                          const sym = inst.symbol.replace(/\.(NS|BO)$/i, '');
                          insertHtml(`<span class="axiom-mention-chip" data-symbol="${inst.symbol}">$${sym}</span>&nbsp;`);
                          setShowMentionPicker(false);
                        }}
                        className="flex w-full items-center justify-between rounded-[4px] px-2 py-1 text-left text-[11.5px] hover:bg-[var(--bg-hover)]"
                      >
                        <span className="font-mono font-semibold">${inst.symbol.replace(/\.(NS|BO)$/i, '')}</span>
                        <span className="truncate pl-2 text-[10.5px] text-[var(--ink-muted)]">{inst.name}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSnapshotPicker((p) => !p)}
                  className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
                >
                  Insert snapshot
                </button>
                {showSnapshotPicker ? (
                  <div className="absolute left-0 top-8 z-30 max-h-60 w-64 overflow-y-auto rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-lg">
                    <div className="px-2 py-1 text-[10px] font-semibold text-[var(--ink-muted)]">Frozen market snapshot (dated)</div>
                    {availableInstruments.map((inst) => (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => {
                          const dateStr = new Date().toISOString().slice(0, 10);
                          insertHtml(
                            `<div class="axiom-snapshot-card" data-snapshot-kind="frozen" data-snapshot-date="${dateStr}" data-snapshot-source="${inst.sourceLabel}"><strong>${inst.name} (${inst.symbol})</strong> — Snapshot ${dateStr}<br/>Price: <strong>${inst.priceText}</strong>${inst.extraText ? ` · ${inst.extraText}` : ''} · Source: ${inst.sourceLabel}</div><p></p>`,
                          );
                          setShowSnapshotPicker(false);
                        }}
                        className="flex w-full items-center justify-between rounded-[4px] px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--bg-hover)]"
                      >
                        <span className="font-mono font-semibold">{inst.symbol}</span>
                        <span className="font-mono text-[10.5px] text-[var(--ink-secondary)]">{inst.priceText}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Editor Surface */}
            <div className="relative flex min-h-0 flex-1 overflow-hidden">
              <div className="axiom-thin-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-8 sm:py-5">
                <div className="mx-auto max-w-3xl">
                  <input
                    value={activeNote.title}
                    onChange={(e) => onUpdateNote(activeNote.id, { title: e.target.value })}
                    placeholder="Note title..."
                    className="w-full bg-transparent text-[22px] font-semibold tracking-tight text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)]"
                  />

                  {/* Tags & Links */}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {activeNote.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onUpdateNote(activeNote.id, { tags: activeNote.tags.filter((x) => x !== t) })}
                        className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--ink-secondary)] hover:bg-[var(--neg-bg)] hover:text-[var(--neg-ink)]"
                      >
                        #{t} ×
                      </button>
                    ))}
                    <input
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && tagDraft.trim()) {
                          e.preventDefault();
                          const next = Array.from(new Set([...activeNote.tags, tagDraft.trim().toLowerCase()]));
                          onUpdateNote(activeNote.id, { tags: next });
                          setTagDraft('');
                        }
                      }}
                      placeholder="+ tag"
                      className="h-5 w-16 bg-transparent px-1 text-[11px] outline-none placeholder:text-[var(--ink-muted)]"
                    />
                    {activeNote.links.map((l) => (
                      <button
                        key={`${l.kind}_${l.id}`}
                        type="button"
                        onClick={() => {
                          if (l.kind === 'instrument') onOpenInstrument(l.id);
                        }}
                        className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-selected)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ink-primary)]"
                      >
                        {l.label}
                      </button>
                    ))}
                    <input
                      value={linkDraft}
                      onChange={(e) => setLinkDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && linkDraft.trim()) {
                          e.preventDefault();
                          const sym = linkDraft.trim().toUpperCase();
                          const exists = activeNote.links.some((l) => l.id.toUpperCase() === sym);
                          if (!exists) {
                            onUpdateNote(activeNote.id, {
                              links: [...activeNote.links, { kind: 'instrument', id: sym, label: sym }],
                            });
                          }
                          setLinkDraft('');
                        }
                      }}
                      placeholder="+ link ticker"
                      className="h-5 w-32 min-w-[110px] bg-transparent px-1 font-mono text-[10.5px] outline-none placeholder:text-[var(--ink-muted)]"
                    />
                  </div>

                  <div className="my-4 h-px bg-[var(--border-divider)]" />

                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    className="axiom-note-editor"
                    onInput={(e) => scheduleAutosave(activeNote.id, e.currentTarget.innerHTML)}
                    onPaste={(e) => {
                      const html = e.clipboardData.getData('text/html');
                      if (html) {
                        e.preventDefault();
                        insertHtml(sanitizeNoteHtml(html));
                      }
                    }}
                  />
                </div>
              </div>

              {/* Revision History Sidebar (overlay drawer below xl) */}
              {showHistory ? (
                <aside className="no-print axiom-thin-scroll absolute inset-y-0 right-0 z-30 w-64 max-w-[85vw] shrink-0 overflow-y-auto border-l border-[var(--border-divider)] bg-[var(--bg-sidebar)] p-3 shadow-xl xl:static xl:shadow-none">
                  <div className="mb-2 flex items-center justify-between text-[12px] font-semibold text-[var(--ink-primary)]">
                    <span>Revision history ({activeNote.revisions.length})</span>
                    <button
                      type="button"
                      onClick={() => setShowHistory(false)}
                      aria-label="Close revision history"
                      className="axiom-icon-btn h-6 w-6 xl:hidden"
                    >
                      ×
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {activeNote.revisions.map((rev, i) => (
                      <div key={rev.id} className="rounded-[6px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-2 text-[11px]">
                        <div className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                          {rev.savedAt.slice(0, 16).replace('T', ' ')}
                        </div>
                        <div className="mt-0.5 truncate font-medium text-[var(--ink-primary)]">{rev.title}</div>
                        <div className="mt-0.5 truncate text-[var(--ink-muted)]">{rev.plainText.slice(0, 60) || 'Empty'}</div>
                        {i > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              cancelPendingSave();
                              onRestoreRevision(activeNote.id, rev.id);
                              if (editorRef.current) {
                                editorRef.current.innerHTML = sanitizeNoteHtml(rev.html);
                              }
                            }}
                            className="mt-1.5 text-[10.5px] font-semibold text-[var(--ink-primary)] underline"
                          >
                            Restore this version
                          </button>
                        ) : (
                          <span className="mt-1 inline-block text-[10px] text-[var(--pos-ink)]">Current</span>
                        )}
                      </div>
                    ))}
                  </div>
                </aside>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
