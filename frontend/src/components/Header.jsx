import { Menu } from "lucide-react";
import { useAppContext } from "../context/AppContext";

export default function Header({ title, onMenuClick }) {
  const {
    datasets,
    analysisRuns,
    selectedDatasetId,
    selectedAnalysisId,
    setSelectedDatasetId,
    setSelectedAnalysisId,
    databaseStatus,
  } = useAppContext();
  return (
    <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
      <div className="flex items-center gap-3">
        <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" onClick={onMenuClick} aria-label="Open navigation"><Menu size={20} /></button>
        <div><p className="hidden text-xs font-medium uppercase tracking-wide text-slate-400 sm:block">LPU Log Intelligence</p><h1 className="text-lg font-semibold text-slate-900">{title}</h1></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="active-dataset">Current dataset</label>
        <select id="active-dataset" className="field-control max-w-48 text-xs sm:text-sm" value={selectedDatasetId || ""} onChange={(event) => setSelectedDatasetId(event.target.value)} aria-label="Current dataset">
          <option value="">All datasets / select</option>
          {datasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.dataset_name}</option>)}
        </select>
        <label className="sr-only" htmlFor="active-analysis">Current analysis run</label>
        <select id="active-analysis" className="field-control max-w-44 text-xs sm:text-sm" value={selectedAnalysisId || ""} onChange={(event) => setSelectedAnalysisId(event.target.value)} aria-label="Current analysis run">
          <option value="">Select analysis run</option>
          {analysisRuns.map((run) => <option key={run.analysis_id} value={run.analysis_id}>Run #{run.analysis_id} · {run.status}</option>)}
        </select>
        <span className="hidden items-center gap-2 rounded-full bg-slate-50 px-3 py-2 text-xs text-slate-600 lg:flex"><span className="h-2 w-2 rounded-full bg-emerald-500" />Memory {databaseStatus === "not_used" ? "active" : databaseStatus}</span>
      </div>
    </header>
  );
}
