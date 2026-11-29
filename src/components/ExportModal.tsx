import { Download, FileJson, Globe, Upload, X } from 'lucide-react';
import { exportProjectJSON, exportStandaloneHTML5 } from '../engine2d/exporter';
import type { GameProject } from '../types/engine2d';
import { PWAInstallButton } from './PWAControls';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: GameProject;
  onImportProject: (project: GameProject) => void;
  onNotify: (msg: string) => void;
}

export function ExportModal({
  open,
  onClose,
  project,
  onImportProject,
  onNotify,
}: ExportModalProps) {
  if (!open) return null;

  const totalEntities = project.scenes.reduce((acc, s) => acc + s.entities.length, 0);

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
          onNotify('Fichier projet JSON invalide.');
          return;
        }
        onImportProject(parsed);
        onNotify(`Projet « ${parsed.title || 'Sans titre'} » importé.`);
        onClose();
      } catch {
        onNotify('Impossible de lire ce fichier JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-[#141923] p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Exporter & Sauvegarder
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {project.title} · {project.scenes.length} scène(s) · {totalEntities} entités
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {/* Standalone HTML5 */}
          <button
            type="button"
            onClick={() => {
              exportStandaloneHTML5(project);
              onNotify('Jeu HTML5 autonome exporté (.html)');
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-lg border border-sky-400/30 bg-sky-500/10 p-4 text-left transition-colors hover:bg-sky-500/18 cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <Globe className="mt-0.5 h-5 w-5 text-sky-400" />
              <div>
                <div className="text-sm font-semibold text-white">
                  Jeu HTML5 autonome (.html)
                </div>
                <div className="mt-0.5 text-xs text-slate-300">
                  Un seul fichier jouable hors-ligne dans n’importe quel navigateur.
                </div>
              </div>
            </div>
            <Download className="h-4 w-4 shrink-0 text-sky-300" />
          </button>

          {/* JSON Project Export */}
          <button
            type="button"
            onClick={() => {
              exportProjectJSON(project);
              onNotify('Projet sauvegardé au format JSON');
            }}
            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/3 p-4 text-left transition-colors hover:bg-white/7 cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <FileJson className="mt-0.5 h-5 w-5 text-emerald-400" />
              <div>
                <div className="text-sm font-semibold text-white">
                  Source du projet (.forge2d.json)
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  Sauvegarde complète de vos scènes, physique et scripts.
                </div>
              </div>
            </div>
            <Download className="h-4 w-4 shrink-0 text-slate-300" />
          </button>

          {/* JSON Project Import */}
          <label className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/3 p-4 text-left transition-colors hover:bg-white/7 cursor-pointer">
            <div className="flex items-start gap-3">
              <Upload className="mt-0.5 h-5 w-5 text-amber-400" />
              <div>
                <div className="text-sm font-semibold text-white">
                  Importer un projet (.json)
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  Chargez un fichier exporté précédemment dans l’éditeur.
                </div>
              </div>
            </div>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
              className="hidden"
            />
          </label>

          <PWAInstallButton variant="card" />
        </div>
      </div>
    </div>
  );
}
