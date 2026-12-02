import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ClusterScatter } from "../components/Charts";
import { EmptyState, Loading, PageTitle, Panel, TableEmpty } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { clusterService } from "../services/clusterService";
import { datasetService } from "../services/datasetService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

const PAGE_SIZE = 25;

export default function ClustersPage() {
  const { selectedAnalysisId, selectedDatasetId } = useAppContext();
  const { notify } = useToast();
  const [selectedLabel, setSelectedLabel] = useState(null);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const clusterLoad = useLoad(
    () => selectedAnalysisId ? clusterService.list(selectedAnalysisId) : Promise.resolve([]),
    [selectedAnalysisId],
  );
  useEffect(() => {
    if (clusterLoad.data?.length && selectedLabel === null) setSelectedLabel(clusterLoad.data[0].cluster_label);
  }, [clusterLoad.data, selectedLabel]);

  const recordsLoad = useLoad(
    () => selectedDatasetId && selectedAnalysisId && selectedLabel !== null
      ? datasetService.records(selectedDatasetId, {
        analysis_id: selectedAnalysisId,
        cluster_label: selectedLabel,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        q: search || undefined,
      })
      : Promise.resolve(null),
    [selectedDatasetId, selectedAnalysisId, selectedLabel, page, search],
  );
  const visualizationLoad = useLoad(
    () => selectedDatasetId && selectedAnalysisId
      ? datasetService.records(selectedDatasetId, { analysis_id: selectedAnalysisId, limit: 500 })
      : Promise.resolve(null),
    [selectedDatasetId, selectedAnalysisId],
  );
  useEffect(() => { if (clusterLoad.error) notify(clusterLoad.error, "error"); }, [clusterLoad.error, notify]);
  useEffect(() => { if (recordsLoad.error) notify(recordsLoad.error, "error"); }, [recordsLoad.error, notify]);

  if (!selectedAnalysisId) return <><PageTitle title="Cluster explorer" /><EmptyState title="Select an analysis run" description="Choose a completed analysis run in the header to inspect its clusters and reduced-dimensional visualization." action={<Link className="primary-button" to="/analysis/configure">Run an analysis</Link>} /></>;
  if (clusterLoad.loading && !clusterLoad.data) return <Loading label="Loading clusters…" />;
  if (clusterLoad.error) return <div role="alert" className="panel text-sm text-red-700">{clusterLoad.error}<button className="ml-3 underline" onClick={clusterLoad.reload}>Retry</button></div>;
  const clusters = clusterLoad.data || [];
  if (!clusters.length) return <><PageTitle title={`Cluster explorer · Run #${selectedAnalysisId}`} /><EmptyState title="No clusters to display" description="The run contains no persisted cluster summaries." /></>;
  const selected = clusters.find((cluster) => cluster.cluster_label === selectedLabel) || clusters[0];
  const records = recordsLoad.data?.items || [];
  const scatterData = visualizationLoad.data?.items || [];
  const total = recordsLoad.data?.total || 0;
  const pages = Math.ceil(total / PAGE_SIZE);

  return <>
    <PageTitle title={`Cluster explorer · Run #${selectedAnalysisId}`} description="Cluster IDs are algorithm labels, not automatically assigned semantic categories. The scatter plot shows reduced-dimensional coordinates, not a literal map of the original feature space." />
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
        <Panel title="Reduced-dimensional view" description={`Points are a maximum of 500 records from the selected run; axes are persisted reduced-dimension components. ${visualizationLoad.data?.total > 500 ? "The chart is sampled to keep the view responsive." : ""}`}>
          <ClusterScatter data={scatterData} />
        </Panel>
        <Panel title={`Records · ${selected.cluster_label === -1 ? "Noise (-1)" : `Cluster ${selected.cluster_label}`}`} description={`${selected.record_count} records in this cluster · ${selected.percentage}% of the dataset`}>
          <label className="mb-4 flex max-w-md items-center gap-2 rounded-lg border border-slate-200 px-3"><Search size={16} className="text-slate-400" /><input className="w-full border-0 py-2 text-sm outline-none" placeholder="Search messages in cluster" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} /></label>
          {recordsLoad.loading && !recordsLoad.data ? <Loading label="Loading cluster records…" /> : <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Timestamp</th><th className="px-3 py-2">Message</th><th className="px-3 py-2">Source / severity</th><th className="px-3 py-2">Source row</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{records.length ? records.map((record) => <tr key={record.id}><td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{record.timestamp ? new Date(record.timestamp).toLocaleString() : "—"}</td><td className="max-w-xl px-3 py-3 text-slate-700">{record.message}</td><td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">{record.source || "—"} · {record.severity || "—"}</td><td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{record.source_file || "—"} · {record.original_row ?? "—"}</td></tr>) : <TableEmpty colSpan={4}>No records match this search.</TableEmpty>}</tbody>
            </table>
          </div>}
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500"><span>{total ? `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} of ${total}` : "No records"}</span><div className="flex gap-2"><button className="secondary-button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}><ArrowLeft size={14} />Previous</button><button className="secondary-button" disabled={!recordsLoad.data?.has_more} onClick={() => setPage((value) => value + 1)}>Next<ArrowRight size={14} /></button></div></div>
        </Panel>
      </div>
      <Panel title="Clusters" description={`${clusters.length} stored cluster labels`}>
        <div className="space-y-2">{clusters.map((cluster) => <button key={cluster.cluster_id} onClick={() => { setSelectedLabel(cluster.cluster_label); setPage(0); }} className={`w-full rounded-lg border p-3 text-left ${cluster.cluster_label === selectedLabel ? "border-blue-300 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}>
          <div className="flex items-center justify-between gap-2"><span className="font-medium text-slate-800">{cluster.cluster_label === -1 ? "Noise (-1)" : `Cluster ${cluster.cluster_label}`}</span><span className="text-xs text-slate-500">{cluster.percentage}%</span></div>
          <p className="mt-1 text-xs text-slate-500">{cluster.record_count} records{cluster.likely_category ? ` · heuristic category: ${cluster.likely_category}` : ""}</p>
        </button>)}</div>
        {selected && <div className="mt-5 border-t border-slate-100 pt-4"><h4 className="text-sm font-semibold text-slate-800">Keywords</h4><div className="mt-2 flex flex-wrap gap-1.5">{(selected.keywords || []).length ? selected.keywords.map((word) => <span key={word} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">{word}</span>) : <span className="text-xs text-slate-500">Not available</span>}</div><h4 className="mt-4 text-sm font-semibold text-slate-800">Representative messages</h4><ul className="mt-2 space-y-2">{(selected.representative_records || []).map((record) => <li key={record.log_record_id} className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600"><p>{record.message}</p><p className="mt-1 text-slate-400">{record.original_filename} · row {record.original_row}</p></li>)}</ul></div>}
      </Panel>
    </div>
  </>;
}
