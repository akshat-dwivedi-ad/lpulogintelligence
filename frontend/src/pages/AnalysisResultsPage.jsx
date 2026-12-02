import { useEffect } from "react";
import { Activity, AlertTriangle, Boxes, CircleHelp } from "lucide-react";
import { Link } from "react-router-dom";
import { DistributionChart } from "../components/Charts";
import { EmptyState, Loading, MetricCard, PageTitle, Panel, PriorityBadge, StatusBadge } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { analysisService } from "../services/analysisService";
import { anomalyService } from "../services/anomalyService";
import { clusterService } from "../services/clusterService";
import { insightService } from "../services/insightService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

export default function AnalysisResultsPage() {
  const { selectedAnalysisId, selectedDataset, analysisRuns, refreshRuns } = useAppContext();
  const { notify } = useToast();
  const load = useLoad(async () => {
    const [summary, metrics, clusters, priorities, insights] = await Promise.all([
      analysisService.summary(selectedAnalysisId),
      analysisService.metrics(selectedAnalysisId),
      clusterService.list(selectedAnalysisId),
      anomalyService.prioritySummary(selectedAnalysisId),
      insightService.list(selectedAnalysisId),
    ]);
    return { summary, metrics, clusters, priorities, insights };
  }, [selectedAnalysisId]);

  useEffect(() => { if (load.error) notify(load.error, "error"); }, [load.error, notify]);
  if (!selectedAnalysisId) return <><PageTitle title="Analysis results" /><EmptyState title="No analysis run selected" description="Select a previous run in the header or configure a new analysis for a validated dataset." action={<Link className="primary-button" to="/analysis/configure">Configure analysis</Link>} /></>;
  if (load.loading && !load.data) return <Loading label={`Loading analysis run #${selectedAnalysisId}…`} />;
  if (!load.data) return <><PageTitle title="Analysis results" /><div role="alert" className="panel text-sm text-red-700">{load.error}<button className="ml-3 underline" onClick={load.reload}>Retry</button></div></>;
  const { summary, metrics, clusters, priorities, insights } = load.data;
  const currentRun = analysisRuns.find((run) => run.analysis_id === selectedAnalysisId);
  const unavailable = (value, status) => value == null ? status || "Not available for this dataset." : value;

  return <>
    <PageTitle title={`Analysis run #${selectedAnalysisId}`} description={`${selectedDataset?.dataset_name || `Dataset ${summary.dataset_id}`} · ${summary.algorithm_configuration?.algorithm || "clustering"} · ${summary.records_analyzed} standardized records`} actions={<div className="flex gap-2"><Link className="secondary-button" to="/clusters"><Boxes size={16} />Clusters</Link><Link className="secondary-button" to="/reports">Reports</Link></div>} />
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <StatusBadge value={summary.status} /><span className="text-sm text-slate-600">Run #{summary.analysis_id} · Dataset #{summary.dataset_id}</span><span className="ml-auto text-xs text-slate-500">Created {summary.created_at ? new Date(summary.created_at).toLocaleString() : "—"}</span>
      {currentRun?.status === "failed" && <span className="w-full text-sm text-red-700">{currentRun.error_message}</span>}
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Records analyzed" value={summary.records_analyzed} icon={Activity} />
      <MetricCard label="Clusters" value={summary.cluster_count} icon={Boxes} />
      <MetricCard label="Flagged anomalies" value={summary.anomalies_detected} icon={AlertTriangle} help={`Detection: ${summary.anomaly_status}`} />
      <MetricCard label="High-priority issues" value={summary.priority_summary?.HIGH ?? 0} />
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <Panel title="Clustering evaluation" description="Scores are descriptive unsupervised metrics, not model accuracy.">
        <div className="space-y-3">
          <div className="flex justify-between gap-4 border-b border-slate-100 pb-3 text-sm"><span className="text-slate-600">Silhouette score</span><strong className="text-slate-800">{unavailable(metrics.silhouette_score, metrics.silhouette_status)}</strong></div>
          <div className="flex justify-between gap-4 border-b border-slate-100 pb-3 text-sm"><span className="text-slate-600">Davies-Bouldin index</span><strong className="text-slate-800">{unavailable(metrics.davies_bouldin_index, metrics.davies_bouldin_status)}</strong></div>
          <div className="flex justify-between gap-4 text-sm"><span className="text-slate-600">DBSCAN noise records</span><strong className="text-slate-800">{metrics.noise_count ?? "Not applicable"}</strong></div>
          {(!metrics.silhouette_score || !metrics.davies_bouldin_index) && <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-500"><CircleHelp size={15} className="mt-0.5 shrink-0" />Unavailable values include their metric-specific reason; clustering labels do not imply semantic categories.</p>}
        </div>
      </Panel>
      <Panel title="Priority distribution" description={priorities.note}><DistributionChart priority data={Object.entries(priorities.priority_counts || {}).map(([name, count]) => ({ name, count }))} /></Panel>
      <Panel title="Run configuration" className="xl:col-span-2">
        <pre className="overflow-x-auto rounded-lg bg-slate-50 p-4 text-xs leading-5 text-slate-700">{JSON.stringify(summary.algorithm_configuration, null, 2)}</pre>
        <p className="mt-3 text-xs text-slate-500">Numerical features used for anomaly analysis: {(summary.feature_configuration?.anomaly_features || []).join(", ") || "anomaly detection not run"}.</p>
      </Panel>
      <Panel title="Insights" action={<Link className="text-sm font-medium text-blue-700 hover:underline" to="/anomalies">Review flagged logs</Link>} className="xl:col-span-2">
        {insights.length ? <div className="grid gap-3 lg:grid-cols-2">{insights.map((insight) => <article key={insight.id} className="rounded-lg border border-slate-200 p-4"><div className="flex items-center justify-between gap-3"><h4 className="font-medium text-slate-800">{insight.title}</h4><PriorityBadge value={insight.priority} /></div><p className="mt-1 text-xs text-slate-500">{insight.category} · heuristic qualification {insight.confidence}</p><p className="mt-3 text-sm text-slate-600">{insight.description}</p><p className="mt-2 text-xs text-slate-500">{insight.possible_explanation}</p><p className="mt-2 text-xs font-medium text-blue-800">Suggested: {insight.suggested_action}</p></article>)}</div> : <p className="text-sm text-slate-500">No insights are stored for this run.</p>}
      </Panel>
    </div>
  </>;
}
