import { useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Clock,
  Download,
  FolderOpen,
  History,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getBoardMeta, type ArduinoBoardType } from '../components-sdk/boards/arduinoFamily';
import {
  downloadProjectJson,
  parseProjectJson,
  type CircuitLabProject,
} from '../utils/projectStorage';

interface ProjectSaveLoadModalProps {
  currentName: string;
  activeBoard: ArduinoBoardType | null;
  hasBreadboard: boolean;
  partsCount: number;
  wiresCount: number;
  codeBytes: number;
  savedProjects: CircuitLabProject[];
  autosaveDraft: CircuitLabProject | null;
  onChangeName: (name: string) => void;
  onBuildCurrentProject: (overrideName?: string) => CircuitLabProject;
  onSaveToBrowser: (name: string) => void;
  onLoadProject: (project: CircuitLabProject) => void;
  onDeleteProject: (id: string) => void;
  onClose: () => void;
}

function formatSavedTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

export function ProjectSaveLoadModal({
  currentName,
  activeBoard,
  hasBreadboard,
  partsCount,
  wiresCount,
  codeBytes,
  savedProjects,
  autosaveDraft,
  onChangeName,
  onBuildCurrentProject,
  onSaveToBrowser,
  onLoadProject,
  onDeleteProject,
  onClose,
}: ProjectSaveLoadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [copied, setCopied] = useState(false);

  const boardLabel = activeBoard ? getBoardMeta(activeBoard).shortName : hasBreadboard ? 'BREADBOARD' : 'EMPTY BENCH';

  const handleSave = () => {
    const clean = currentName.trim() || 'Untitled Circuit';
    onSaveToBrowser(clean);
    setStatusMsg({ ok: true, text: `Saved "${clean}" to browser storage.` });
  };

  const handleExport = () => {
    const project = onBuildCurrentProject();
    downloadProjectJson(project);
    setStatusMsg({ ok: true, text: `Exported "${project.name}.circuitlab.json".` });
  };

  const handleCopyJson = async () => {
    const project = onBuildCurrentProject();
    try {
      await navigator.clipboard.writeText(JSON.stringify(project, null, 2));
      setCopied(true);
      setStatusMsg({ ok: true, text: 'Copied project JSON to clipboard — paste to share!' });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMsg({ ok: false, text: 'Clipboard unavailable — use EXPORT .JSON instead.' });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseProjectJson(String(reader.result ?? ''));
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error });
      } else {
        onLoadProject(res.project);
        setStatusMsg({ ok: true, text: `Loaded "${res.project.name}"!` });
        onClose();
      }
    };
    reader.onerror = () => {
      setStatusMsg({ ok: false, text: 'Failed to read selected file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadPasted = () => {
    const res = parseProjectJson(pasteText);
    if (!res.ok) {
      setStatusMsg({ ok: false, text: res.error });
      return;
    }
    onLoadProject(res.project);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D12]/72 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#111820] text-[#E6EEF2] shadow-[0_28px_72px_rgba(0,0,0,0.68)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0D131A] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#7CECF2]/30 bg-[#0B2238]">
              <FolderOpen className="h-4 w-4 text-[#7CECF2]" />
            </div>
            <div>
              <h2 className="font-display text-[15px] font-bold tracking-tight text-white">
                Save, Load &amp; Share Experiment
              </h2>
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#8DA2B5]">
                CIRCUIT · WIRES · CODE · 3D ENVIRONMENT (.CIRCUITLAB.JSON)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Status Banner */}
          {statusMsg && (
            <div
              className={`rounded-lg border px-3 py-2 font-mono-tech text-[11px] font-semibold ${
                statusMsg.ok
                  ? 'border-[#22E57A]/35 bg-[#22E57A]/12 text-[#86EFAC]'
                  : 'border-red-400/35 bg-red-500/15 text-red-200'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {/* 1. Save / Export Current Bench */}
          <div className="rounded-xl border border-white/10 bg-[#161F29] p-3.5">
            <div className="mb-2 flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#8DA2B5]">
              <span className="font-bold text-[#7CECF2]">CURRENT WORKBENCH</span>
              <span>
                {boardLabel} · {partsCount} PARTS · {wiresCount} WIRES · {codeBytes} B
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={currentName}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="Name your experiment (e.g. PIR Relay Alarm)"
                className="flex-1 rounded-lg border border-white/14 bg-[#0D131A] px-3 py-2 font-display text-[13px] font-semibold text-white outline-none transition placeholder:text-[#64748B] focus:border-[#7CECF2]"
              />
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#007D84] px-3.5 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-[#00949C]"
              >
                <Save className="h-3.5 w-3.5" />
                SAVE
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-[#0E151D] px-3 py-1.5 font-mono-tech text-[10.5px] font-bold text-[#D6E4EE] transition hover:border-[#7CECF2]/50 hover:text-white"
              >
                <Download className="h-3.5 w-3.5 text-[#38BDF8]" />
                EXPORT .JSON FILE
              </button>

              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-[#0E151D] px-3 py-1.5 font-mono-tech text-[10.5px] font-bold text-[#D6E4EE] transition hover:border-[#7CECF2]/50 hover:text-white"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#22E57A]" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5 text-[#FACC15]" />
                )}
                {copied ? 'COPIED!' : 'COPY JSON TO SHARE'}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E85D2A]/45 bg-[#E85D2A]/16 px-3 py-1.5 font-mono-tech text-[10.5px] font-bold text-[#FDBA74] transition hover:bg-[#E85D2A]/28 hover:text-white"
              >
                <Upload className="h-3.5 w-3.5" />
                IMPORT .JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setPasteOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#0E151D] px-2.5 py-1.5 font-mono-tech text-[10px] font-bold text-[#9FB1C1] transition hover:border-white/30 hover:text-white"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                PASTE JSON
              </button>
            </div>

            {pasteOpen && (
              <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                <textarea
                  rows={4}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder='Paste shared CircuitLab JSON here...'
                  className="w-full rounded-lg border border-white/14 bg-[#0B1016] p-2.5 font-mono-tech text-[11px] text-[#B8E0EC] outline-none focus:border-[#7CECF2]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPasteOpen(false)}
                    className="rounded-md px-2.5 py-1 font-mono-tech text-[10px] font-bold text-[#94A3B8] hover:text-white"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadPasted}
                    className="rounded-md bg-[#E85D2A] px-3 py-1 font-mono-tech text-[10px] font-bold text-white hover:bg-[#F97316]"
                  >
                    LOAD PASTED CIRCUIT
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2. Browser Auto-Save Recovery Slot */}
          {autosaveDraft && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#38BDF8]/25 bg-[#0D2130]/75 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#7CECF2]">
                  <History className="h-3.5 w-3.5" />
                  AUTO-SAVED DRAFT
                </div>
                <div className="mt-0.5 truncate font-display text-[12.5px] font-semibold text-white">
                  {autosaveDraft.name}{' '}
                  <span className="font-mono-tech text-[10px] font-normal text-[#9FB1C1]">
                    ({autosaveDraft.parts.length} parts · {autosaveDraft.wires.length} wires ·{' '}
                    {formatSavedTime(autosaveDraft.savedAt)})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLoadProject(autosaveDraft);
                  onClose();
                }}
                className="shrink-0 rounded-lg border border-[#7CECF2]/40 bg-[#0E3148] px-3 py-1.5 font-mono-tech text-[10px] font-bold text-[#7CECF2] transition hover:bg-[#144766] hover:text-white"
              >
                RESTORE
              </button>
            </div>
          )}

          {/* 3. Saved Experiments Library */}
          <div>
            <div className="mb-2 flex items-center justify-between font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#8DA2B5]">
              <span>SAVED EXPERIMENTS IN THIS BROWSER ({savedProjects.length})</span>
              <span>LOCAL STORAGE</span>
            </div>

            {savedProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/12 bg-[#141B24]/60 px-4 py-6 text-center font-mono-tech text-[11px] text-[#7F93A6]">
                No saved experiments yet. Name your circuit above and click <strong>SAVE</strong> or{' '}
                <strong>EXPORT .JSON</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {savedProjects.map((proj) => {
                  const pBoard = proj.activeBoard
                    ? getBoardMeta(proj.activeBoard).shortName
                    : proj.hasBreadboard
                      ? 'BREADBOARD'
                      : 'EMPTY';
                  return (
                    <div
                      key={proj.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#161F29] px-3.5 py-2.5 transition hover:border-white/20"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-display text-[13px] font-bold text-white">
                          {proj.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-tech text-[10px] text-[#8DA2B5]">
                          <span className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-[#B8E0EC]">
                            {pBoard}
                          </span>
                          <span>
                            {proj.parts.length} parts · {proj.wires.length} wires
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#64748B]">
                            <Clock className="h-2.5 w-2.5" />
                            {formatSavedTime(proj.savedAt)}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadProject(proj);
                            onClose();
                          }}
                          className="rounded-lg bg-[#007D84] px-3 py-1.5 font-mono-tech text-[10px] font-bold text-white transition hover:bg-[#00949C]"
                        >
                          LOAD
                        </button>
                        <button
                          type="button"
                          title="Export .circuitlab.json"
                          onClick={() => downloadProjectJson(proj)}
                          className="rounded-lg border border-white/12 bg-[#0D131A] p-1.5 text-[#9FB1C1] transition hover:border-[#7CECF2]/50 hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete saved experiment"
                          onClick={() => onDeleteProject(proj.id)}
                          className="rounded-lg border border-white/10 bg-[#0D131A] p-1.5 text-[#94A3B8] transition hover:border-red-400/50 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
