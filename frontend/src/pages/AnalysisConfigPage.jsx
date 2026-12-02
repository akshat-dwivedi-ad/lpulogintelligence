import { useState } from "react";
import { AlertCircle, Play } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { EmptyState, PageTitle, Panel, StatusBadge } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { useToast } from "../components/ToastProvider";
import { analysisService } from "../services/analysisService";

export default function AnalysisConfigPage() {
  const { selectedDataset, setSelectedAnalysisId, refreshRuns } = useAppContext();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [algorithm, setAlgorithm] = useState("kmeans");
  const [clusterCount, setClusterCount] = useState(3);
  const [eps, setEps] = useState(0.8);
  const [minSamples, setMinSamples] = useState(3);
  const [randomState, setRandomState] = useState(42);
  const [contamination, setContamination] = useState("auto");
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState("");

  const canRun = selectedDataset?.status === "validated" && selectedDataset.total_records > 0;
  const start = async (event) => {
    event.preventDefault();
    if (!canRun || running) return;
    setRunning(true);
    setStage("Clustering standardized records");
    try {
      const request = {
        algorithm,
        random_state: Number(randomState),
        ...(algorithm === "kmeans" ? { n_clusters: Number(clusterCount) } : { eps: Number(eps), min_samples: Number(minSamples) }),
      };
      const response = await analysisService.start(selectedDataset.id, request);
      const analysisId = response.analysis_id;
      setSelectedAnalysisId(analysisId);
      await refreshRuns();
      setStage("Running Isolation Forest");
      try {
        await analysisService.runAnomalies(analysisId, {
          contamination: contamination === "auto" ? "auto" : Number(contamination),
          random_state: Number(randomState),
        });
        notify(`Analysis run #${analysisId} completed with clustering and anomaly detection.`);
      } catch (error) {
        notify(`Clustering completed, but anomaly detection failed: ${error.message}`, "error");
      }
      await refreshRuns();
      setSelectedAnalysisId(analysisId);
      navigate("/analysis/results");
    } catch (error) {
      notify(error.message, "error");
      const runs = await refreshRuns().catch(() => []);
      if (runs[0]) setSelectedAnalysisId(runs[0].analysis_id);
    } finally {
      setRunning(false);
      setStage("");
    }
  };

  if (!selectedDataset) return <><PageTitle title="Analysis configuration" /><EmptyState title="Choose a validated dataset" description="Upload a workbook, confirm its field mapping, and pass validation before starting analysis." action={<Link className="primary-button" to="/datasets">View datasets</Link>} /></>;
  return <>
    <PageTitle title="Analysis configuration" description="Choose a clustering method and anomaly settings. The backend runs and persists each analysis under a unique run ID." />
    <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div><p className="text-sm font-semibold text-slate-800">{selectedDataset.dataset_name}</p><p className="text-xs text-slate-500">{selectedDataset.original_filename} · {selectedDataset.total_records} stored records</p></div><StatusBadge value={selectedDataset.status} />
    </div>
    {!canRun && <div role="alert" className="mb-5 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertCircle size={18} />This dataset is not validated or has no stored records. Complete data validation before analysis.</div>}
    <form onSubmit={start} className="grid gap-5 xl:grid-cols-2">
      <Panel title="Clustering configuration" description="Cluster labels are algorithm identifiers and do not have inherent semantic meaning.">
        <div className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">Algorithm<select className="field-control mt-1.5" value={algorithm} onChange={(event) => setAlgorithm(event.target.value)}><option value="kmeans">K-Means</option><option value="dbscan">DBSCAN</option></select></label>
          {algorithm === "kmeans" ? <label className="block text-sm font-medium text-slate-700">Number of clusters<input className="field-control mt-1.5" type="number" min="1" max={Math.max(selectedDataset.total_records, 1)} value={clusterCount} onChange={(event) => setClusterCount(event.target.value)} required /><span className="mt-1 block text-xs font-normal text-slate-500">Must not exceed {selectedDataset.total_records} stored records.</span></label> : <>
            <label className="block text-sm font-medium text-slate-700">Epsilon<input className="field-control mt-1.5" type="number" min="0.0001" max="100" step="0.05" value={eps} onChange={(event) => setEps(event.target.value)} required /></label>
            <label className="block text-sm font-medium text-slate-700">Minimum samples<input className="field-control mt-1.5" type="number" min="1" max="10000" value={minSamples} onChange={(event) => setMinSamples(event.target.value)} required /></label>
          </>}
          <label className="block text-sm font-medium text-slate-700">Reproducible random state<input className="field-control mt-1.5" type="number" min="0" max="2147483647" value={randomState} onChange={(event) => setRandomState(event.target.value)} required /></label>
        </div>
      </Panel>
      <Panel title="Anomaly detection" description="Isolation Forest uses derived numeric text and record features; higher displayed scores mean stronger anomaly evidence.">
        <label className="block text-sm font-medium text-slate-700">Contamination
          <select className="field-control mt-1.5" value={contamination} onChange={(event) => setContamination(event.target.value)}>
            <option value="auto">Auto (estimator default)</option><option value="0.01">1%</option><option value="0.05">5%</option><option value="0.1">10%</option><option value="0.2">20%</option><option value="0.5">50% (maximum)</option>
          </select>
        </label>
        <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          <p className="font-medium text-slate-800">Analysis lifecycle</p>
          <ol className="ml-5 mt-2 list-decimal"><li>Create a persisted clustering run.</li><li>Calculate metrics, keywords, and representative records.</li><li>Run Isolation Forest on engineered numeric features.</li><li>Persist anomaly evidence, priorities, and insights.</li></ol>
          <p className="mt-3 text-xs">An anomaly is an unusual pattern, not a confirmed security incident or root cause.</p>
        </div>
        <button className="primary-button mt-5 w-full" type="submit" disabled={!canRun || running}><Play size={16} />{running ? stage || "Running analysis…" : "Start analysis"}</button>
      </Panel>
    </form>
  </>;
}
