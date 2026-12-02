import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState, Loading, PageTitle, Panel, PriorityBadge, TableEmpty } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { datasetService } from "../services/datasetService";
import { clusterService } from "../services/clusterService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

const PAGE_SIZE = 50;

export default function AnomaliesPage() {
  const { selectedAnalysisId, selectedDatasetId } = useAppContext();
  const { notify } = useToast();
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const recordsLoad = useLoad(
    () => selectedDatasetId && selectedAnalysisId
      ? datasetService.records(selectedDatasetId, {
        analysis_id: selectedAnalysisId,
        is_anomaly: true,
        priority: priority || undefined,
        q: query || undefined,
        sort_by: "timestamp",
        sort_order: "desc",
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      })
      : Promise.resolve(null),
    [selectedDatasetId, selectedAnalysisId, query, priority, page],
  );
  const clusterLoad = useLoad(() => selectedAnalysisId ? clusterService.list(selectedAnalysisId) : Promise.resolve([]), [selectedAnalysisId]);
  useEffect(() => { if (recordsLoad.error) notify(recordsLoad.error, "error"); }, [recordsLoad.error, notify]);
  useEffect(() => { if (clusterLoad.error) notify(clusterLoad.error, "error"); }, [clusterLoad.error, notify]);
  const clusterCategories = useMemo(() => new Map((clusterLoad.data || []).map((item) => [item.cluster_label, item.likely_category])), [clusterLoad.data]);

  if (!selectedAnalysisId || !selectedDatasetId) return <><PageTitle title="Anomalies and issues" /><EmptyState title="Select an analysis run" description="Anomaly scores and priority estimates are specific to an analysis run. Choose one in the header." action={<Link className="primary-button" to="/analysis/configure">Configure analysis</Link>} /></>;
  if (recordsLoad.loading && !recordsLoad.data) return <Loading label="Loading flagged records…" />;
  if (recordsLoad.error) return <div role="alert" className="panel text-sm text-red-700">{recordsLoad.error}<button className="ml-3 underline" onClick={recordsLoad.reload}>Retry</button></div>;
  const data = recordsLoad.data || { items: [], total: 0 };
  const pageCount = Math.ceil(data.total / PAGE_SIZE);

  return <>
    <PageTitle title={`Anomalies and issues · Run #${selectedAnalysisId}`} description="An anomaly is an unusual pattern flagged by the configured model. It does not by itself establish a security incident." />
    <Panel title={`${data.total} flagged records`} description="Priorities are rule-based operational estimates and are distinct from anomaly classification.">
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="flex min-w-56 flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3"><Search size={16} className="text-slate-400" /><input className="w-full border-0 py-2 text-sm outline-none" placeholder="Search anomaly messages" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
        <select className="field-control w-44" value={priority} onChange={(event) => { setPriority(event.target.value); setPage(0); }} aria-label="Filter by priority"><option value="">All priorities</option><option value="HIGH">High priority</option><option value="MEDIUM">Medium priority</option><option value="LOW">Low priority</option></select>
      </div>
      <div className="overflow-x-auto"><table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Timestamp</th><th className="px-3 py-2">Message</th><th className="px-3 py-2">Source</th><th className="px-3 py-2">Severity</th><th className="px-3 py-2">Anomaly score</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">Category / source row</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{data.items.length ? data.items.map((record) => <tr key={record.id} className="cursor-pointer hover:bg-blue-50" onClick={() => setSelected(record)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") setSelected(record); }}>
          <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{record.timestamp ? new Date(record.timestamp).toLocaleString() : "—"}</td><td className="max-w-lg px-3 py-3 text-slate-700">{record.message}</td><td className="px-3 py-3 text-slate-600">{record.source || "—"}</td><td className="px-3 py-3 text-slate-600">{record.severity || "—"}</td><td className="px-3 py-3 font-mono text-xs text-slate-700">{record.anomaly_score?.toFixed(5) ?? "—"}</td><td className="px-3 py-3"><PriorityBadge value={record.priority} /></td><td className="px-3 py-3 text-xs text-slate-500">{clusterCategories.get(record.cluster_label) || "Not classified"}<br />{record.source_file || "—"} · row {record.original_row ?? "—"}</td>
        </tr>) : <TableEmpty colSpan={7}>No flagged records match these filters, or anomaly detection has not completed.</TableEmpty>}</tbody>
      </table></div>
      <div className="mt-4 flex items-center justify-between text-xs text-slate-500"><span>{data.total ? `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, data.total)} of ${data.total}` : "No records"}</span><div className="flex gap-2"><button className="secondary-button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}><ArrowLeft size={14} />Previous</button><button className="secondary-button" disabled={!recordsLoad.data?.has_more} onClick={() => setPage((value) => value + 1)}>Next<ArrowRight size={14} /></button></div></div>
    </Panel>
    {selected && <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={() => setSelected(null)}><aside role="dialog" aria-modal="true" aria-label="Anomaly record details" className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-slate-400">Flagged record #{selected.id}</p><h3 className="mt-1 text-lg font-semibold text-slate-900">Anomaly details</h3></div><button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setSelected(null)} aria-label="Close details"><X size={18} /></button></div>
      <div className="mt-5 space-y-4">
        <div className="flex items-center gap-2"><PriorityBadge value={selected.priority} /><span className="text-sm text-slate-600">Score {selected.anomaly_score?.toFixed(6) ?? "unavailable"}</span></div>
        <section><h4 className="text-sm font-semibold text-slate-800">Full message</h4><p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{selected.message}</p></section>
        <section><h4 className="text-sm font-semibold text-slate-800">Detection evidence</h4><p className="mt-2 text-sm text-slate-600">{selected.detection_reason || "Detection explanation is unavailable."}</p></section>
        <section><h4 className="text-sm font-semibold text-slate-800">Priority evidence</h4>{selected.priority_evidence?.length ? <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">{selected.priority_evidence.map((item, index) => <li key={`${item.type}-${index}`}>{item.description || item.type}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No rule evidence is recorded.</p>}</section>
        <section><h4 className="text-sm font-semibold text-slate-800">Traceability</h4><p className="mt-2 text-sm text-slate-600">{selected.source_file || "Unknown file"} · {selected.sheet_name || "Unknown sheet"} · original row {selected.original_row ?? "unknown"}</p><p className="mt-1 text-sm text-slate-500">{selected.timestamp || "No timestamp"} · {selected.source || "No source"} · {selected.severity || "No severity"}</p></section>
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">A flagged anomaly indicates statistical unusualness, not a confirmed security incident. Review the original record and surrounding operational context.</p>
      </div>
    </aside></div>}
  </>;
}
