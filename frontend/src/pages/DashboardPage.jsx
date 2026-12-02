import { useEffect } from "react";
import { Activity, AlertTriangle, Boxes, Database, FileClock, FileSpreadsheet, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { BarSummaryChart, DistributionChart, TrendChart } from "../components/Charts";
import { EmptyState, Loading, MetricCard, PageTitle, Panel, PriorityBadge, StatusBadge } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { dashboardService } from "../services/dashboardService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

export default function DashboardPage() {
  const { selectedDatasetId, selectedAnalysisId, datasets, analysisRuns, databaseStatus, setSelectedDatasetId, setSelectedAnalysisId } = useAppContext();
  const { notify } = useToast();
  const query = useLoad(
    () => dashboardService.summary({
      ...(selectedDatasetId ? { dataset_id: selectedDatasetId } : {}),
      ...(selectedAnalysisId ? { analysis_id: selectedAnalysisId } : {}),
    }),
    [selectedDatasetId, selectedAnalysisId],
  );
  useEffect(() => { if (query.error) notify(query.error, "error"); }, [query.error, notify]);
  const summary = query.data;
  const totals = summary?.totals || {};
  const priorities = totals.priorities || {};

  if (query.loading && !summary) return <Loading label="Loading workspace overview…" />;
  return <>
    <PageTitle title="Workspace overview" description="A live view of uploaded log data, analysis activity, and operational signals." actions={<Link className="primary-button" to="/upload">Upload logs</Link>} />
    {query.error && <div role="alert" className="mb-5 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><span>{query.error}</span><button className="font-medium underline" onClick={query.reload}>Retry</button></div>}
    {datasets.length === 0 ? <EmptyState title="Start with a log workbook" description="Upload an .xlsx or .xls file to inspect its sheets, confirm field mappings, validate the records, and begin an analysis." action={<Link className="primary-button" to="/upload">Upload first dataset</Link>} /> : <>
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <Database size={17} className="text-blue-700" />
        <span className="text-sm font-medium text-slate-700">Showing</span>
        <select className="field-control max-w-xs" value={selectedDatasetId || ""} onChange={(event) => setSelectedDatasetId(event.target.value)} aria-label="Dashboard dataset filter">
          <option value="">All datasets</option>{datasets.map((dataset) => <option value={dataset.id} key={dataset.id}>{dataset.dataset_name}</option>)}
        </select>
        {analysisRuns.length > 0 && <select className="field-control max-w-xs" value={selectedAnalysisId || ""} onChange={(event) => setSelectedAnalysisId(event.target.value)} aria-label="Dashboard analysis filter"><option value="">Latest completed run</option>{analysisRuns.map((run) => <option key={run.analysis_id} value={run.analysis_id}>Run #{run.analysis_id} · {run.status}</option>)}</select>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total datasets" value={totals.datasets ?? "—"} icon={Database} />
        <MetricCard label="Processed log records" value={totals.processed_records ?? "—"} icon={FileSpreadsheet} />
        <MetricCard label="Clusters in selected run" value={totals.clusters ?? "—"} icon={Boxes} />
        <MetricCard label="Flagged anomalies" value={totals.anomalies ?? "—"} icon={ShieldAlert} />
        <MetricCard label="Low priority" value={priorities.low ?? "—"} />
        <MetricCard label="Medium priority" value={priorities.medium ?? "—"} />
        <MetricCard label="High priority" value={priorities.high ?? "—"} />
        <MetricCard label="Storage mode" value={databaseStatus === "not_used" ? "In-memory only" : databaseStatus} icon={Activity} help="Data exists only while this backend process is running" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel title="Logs by severity" description="Stored canonical severity values"><BarSummaryChart data={summary?.logs_by_severity} /></Panel>
        <Panel title="Logs by source" description="Most frequent non-empty sources"><BarSummaryChart data={summary?.logs_by_source} horizontal /></Panel>
        <Panel title="Logs over time" description="Daily counts for records with timestamps"><TrendChart data={summary?.logs_over_time} /></Panel>
        <Panel title="Cluster distribution" description="Cluster labels are algorithm identifiers, not semantic names"><BarSummaryChart data={summary?.cluster_distribution} /></Panel>
        <Panel title="Anomaly distribution" description="Anomaly status is not a security or incident verdict"><DistributionChart data={summary?.anomaly_distribution} /></Panel>
        <Panel title="Priority distribution" description="Rule-based operational priority"><DistributionChart data={summary?.priority_distribution} priority /></Panel>
        <Panel title="Frequently occurring messages"><BarSummaryChart data={(summary?.frequent_messages || []).map((item) => ({ name: item.message.slice(0, 32), count: item.count }))} horizontal /></Panel>
        <Panel title="Dataset quality warnings" description="Datasets that still need mapping or validation">
          {summary?.quality_warnings?.length ? <ul className="space-y-3">{summary.quality_warnings.map((item) => <li key={item.dataset_id} className="flex items-start gap-2 text-sm"><AlertTriangle size={17} className="mt-0.5 text-amber-600" /><span><Link className="font-medium text-blue-700 hover:underline" to={`/datasets/${item.dataset_id}`}>{item.dataset_name}</Link><span className="block text-slate-500">{item.message}</span></span></li>)}</ul> : <p className="text-sm text-slate-500">No pending validation warnings for recent datasets.</p>}
        </Panel>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel title="Recent datasets" action={<Link to="/datasets" className="text-sm font-medium text-blue-700 hover:underline">View all</Link>}>
          <div className="divide-y divide-slate-100">{summary?.recent_datasets?.map((dataset) => <div key={dataset.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><Link className="truncate text-sm font-medium text-slate-800 hover:text-blue-700" to={`/datasets/${dataset.id}`}>{dataset.dataset_name}</Link><p className="truncate text-xs text-slate-500">{dataset.original_filename} · {dataset.total_records} records</p></div><StatusBadge value={dataset.status} /></div>)}</div>
        </Panel>
        <Panel title="Recent analysis runs" action={<FileClock size={17} className="text-slate-400" />}>
          <div className="divide-y divide-slate-100">{summary?.recent_analysis_runs?.map((run) => <button key={run.analysis_id} onClick={() => { setSelectedDatasetId(run.dataset_id); setSelectedAnalysisId(run.analysis_id); }} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-slate-50"><span><span className="block text-sm font-medium text-slate-800">Run #{run.analysis_id} · {run.algorithm || "analysis"}</span><span className="text-xs text-slate-500">Dataset {run.dataset_id} · {run.anomaly_status} anomalies</span></span><StatusBadge value={run.status} /></button>)}</div>
        </Panel>
      </div>
      <Panel title="Important insights" className="mt-5">
        {summary?.important_insights?.length ? <div className="grid gap-3 md:grid-cols-2">{summary.important_insights.map((insight) => <div className="rounded-lg border border-slate-200 p-4" key={insight.id}><div className="flex items-center justify-between gap-3"><h4 className="font-medium text-slate-800">{insight.title}</h4><PriorityBadge value={insight.priority} /></div><p className="mt-1 text-xs text-slate-500">{insight.category} · heuristic confidence {insight.confidence}</p><p className="mt-2 text-sm text-slate-600">{insight.description}</p></div>)}</div> : <p className="text-sm text-slate-500">Select or create a completed analysis run to view its insights.</p>}
      </Panel>
    </>}
  </>;
}
