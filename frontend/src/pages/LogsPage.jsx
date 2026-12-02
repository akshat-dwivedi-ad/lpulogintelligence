import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState, Loading, PageTitle, Panel, PriorityBadge, TableEmpty } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { datasetService } from "../services/datasetService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

const PAGE_SIZE = 50;

export default function LogsPage() {
  const { selectedDatasetId, selectedAnalysisId } = useAppContext();
  const { notify } = useToast();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [severity, setSeverity] = useState("");
  const [priority, setPriority] = useState("");
  const [anomaly, setAnomaly] = useState("");
  const [cluster, setCluster] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sortBy, setSortBy] = useState("timestamp");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const load = useLoad(
    () => selectedDatasetId ? datasetService.records(selectedDatasetId, {
      analysis_id: selectedAnalysisId || undefined,
      q: query || undefined,
      source: source || undefined,
      severity: severity || undefined,
      priority: selectedAnalysisId ? (priority || undefined) : undefined,
      is_anomaly: selectedAnalysisId && anomaly !== "" ? anomaly === "true" : undefined,
      cluster_label: selectedAnalysisId && cluster !== "" ? Number(cluster) : undefined,
      timestamp_from: from ? `${from}T00:00:00` : undefined,
      timestamp_to: to ? `${to}T23:59:59` : undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    }) : Promise.resolve(null),
    [selectedDatasetId, selectedAnalysisId, query, source, severity, priority, anomaly, cluster, from, to, sortBy, sortOrder, page],
  );
  useEffect(() => { if (load.error) notify(load.error, "error"); }, [load.error, notify]);
  const setFilter = (setter) => (event) => { setter(event.target.value); setPage(0); };
  const sort = (column) => {
    if (sortBy === column) setSortOrder((value) => value === "asc" ? "desc" : "asc");
    else { setSortBy(column); setSortOrder("asc"); }
    setPage(0);
  };
  const sortButton = (label, column) => <button className="inline-flex items-center gap-1" onClick={() => sort(column)}>{label}{sortBy === column && (sortOrder === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button>;

  if (!selectedDatasetId) return <><PageTitle title="Log explorer" /><EmptyState title="Select a dataset" description="Choose a dataset in the header or upload an Excel file to browse standardized log records." action={<Link className="primary-button" to="/datasets">View datasets</Link>} /></>;
  if (load.loading && !load.data) return <Loading label="Searching standardized records…" />;
  if (load.error) return <div role="alert" className="panel text-sm text-red-700">{load.error}<button className="ml-3 underline" onClick={load.reload}>Retry</button></div>;
  const data = load.data || { items: [], total: 0 };
  const first = data.total ? page * PAGE_SIZE + 1 : 0;
  const last = Math.min((page + 1) * PAGE_SIZE, data.total);

  return <>
    <PageTitle title="Log explorer" description={`Search standardized records${selectedAnalysisId ? ` and run-specific analysis results from run #${selectedAnalysisId}` : ""}. Original workbook values and row references remain available.`} />
    <Panel title={`${data.total.toLocaleString()} matching records`} description="Filters and pagination are applied by the backend. Cluster, anomaly, and priority filters require a selected analysis run.">
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3"><Search size={15} className="text-slate-400" /><input className="w-full border-0 py-2 text-sm outline-none" placeholder="Search message" value={query} onChange={setFilter(setQuery)} /></label>
        <input aria-label="Filter by source" className="field-control" placeholder="Source contains…" value={source} onChange={setFilter(setSource)} />
        <input aria-label="Filter by severity" className="field-control" placeholder="Severity (exact)" value={severity} onChange={setFilter(setSeverity)} />
        <div className="flex gap-2"><input aria-label="Start date" className="field-control min-w-0" type="date" value={from} onChange={setFilter(setFrom)} /><input aria-label="End date" className="field-control min-w-0" type="date" value={to} onChange={setFilter(setTo)} /></div>
        <select className="field-control" aria-label="Anomaly filter" disabled={!selectedAnalysisId} value={anomaly} onChange={setFilter(setAnomaly)}><option value="">All anomaly status</option><option value="true">Flagged anomaly</option><option value="false">Not flagged</option></select>
        <input aria-label="Cluster label" className="field-control" type="number" placeholder="Cluster label" disabled={!selectedAnalysisId} value={cluster} onChange={setFilter(setCluster)} />
        <select className="field-control" aria-label="Priority filter" disabled={!selectedAnalysisId} value={priority} onChange={setFilter(setPriority)}><option value="">All priorities</option><option value="HIGH">High priority</option><option value="MEDIUM">Medium priority</option><option value="LOW">Low priority</option></select>
        <button className="secondary-button justify-center" onClick={() => { setQuery(""); setSource(""); setSeverity(""); setPriority(""); setAnomaly(""); setCluster(""); setFrom(""); setTo(""); setPage(0); }}>Clear filters</button>
      </div>
      {from && to && from > to && <p role="alert" className="mb-3 text-sm text-red-700">Start date must be on or before end date.</p>}
      <div className="overflow-x-auto"><table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">{sortButton("Timestamp", "timestamp")}</th><th className="px-3 py-2">{sortButton("Message", "message")}</th><th className="px-3 py-2">{sortButton("Source", "source")}</th><th className="px-3 py-2">{sortButton("Severity", "severity")}</th>{selectedAnalysisId && <><th className="px-3 py-2">Cluster</th><th className="px-3 py-2">Anomaly / priority</th></>}<th className="px-3 py-2">{sortButton("Original row", "original_row")}</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{data.items.length ? data.items.map((record) => <tr key={record.id} className="cursor-pointer hover:bg-blue-50" onClick={() => setSelected(record)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") setSelected(record); }}>
          <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{record.timestamp ? new Date(record.timestamp).toLocaleString() : "—"}</td><td className="max-w-xl px-3 py-3 text-slate-700">{record.message}</td><td className="px-3 py-3 text-slate-600">{record.source || "—"}</td><td className="px-3 py-3 text-slate-600">{record.severity || "—"}</td>{selectedAnalysisId && <><td className="px-3 py-3 text-slate-600">{record.cluster_label ?? "—"}</td><td className="px-3 py-3">{record.is_anomaly === true ? <span className="mr-2 text-xs font-medium text-red-700">Flagged</span> : <span className="mr-2 text-xs text-slate-400">{record.is_anomaly === false ? "Normal" : "—"}</span>}<PriorityBadge value={record.priority} /></td></>}<td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{record.source_file || "—"} · {record.original_row ?? "—"}</td>
        </tr>) : <TableEmpty colSpan={selectedAnalysisId ? 7 : 5}>No records match the selected filters.</TableEmpty>}</tbody>
      </table></div>
      <div className="mt-4 flex items-center justify-between text-xs text-slate-500"><span>{first}–{last} of {data.total}</span><div className="flex gap-2"><button className="secondary-button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}><ArrowLeft size={14} />Previous</button><button className="secondary-button" disabled={!load.data?.has_more} onClick={() => setPage((value) => value + 1)}>Next<ArrowRight size={14} /></button></div></div>
    </Panel>
    {selected && <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={() => setSelected(null)}><aside role="dialog" aria-modal="true" aria-label="Log record details" className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-wide text-slate-400">Record #{selected.id}</p><h3 className="mt-1 text-lg font-semibold">Log record details</h3></div><button onClick={() => setSelected(null)} aria-label="Close record details" className="rounded-lg p-2 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="mt-5 space-y-4"><section><h4 className="text-sm font-semibold">Standardized record</h4><pre className="mt-2 overflow-auto rounded-lg bg-slate-50 p-3 text-xs leading-5">{JSON.stringify({ timestamp: selected.timestamp, message: selected.message, severity: selected.severity, source: selected.source, user: selected.user, cluster_label: selected.cluster_label, anomaly_score: selected.anomaly_score, is_anomaly: selected.is_anomaly, priority: selected.priority, priority_evidence: selected.priority_evidence }, null, 2)}</pre></section><section><h4 className="text-sm font-semibold">Original record</h4><pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-slate-50 p-3 text-xs leading-5">{JSON.stringify(selected.original_data, null, 2)}</pre></section><p className="text-sm text-slate-500">Source: {selected.source_file || "—"} · sheet {selected.sheet_name || "—"} · original row {selected.original_row ?? "—"}</p></div>
    </aside></div>}
  </>;
}
