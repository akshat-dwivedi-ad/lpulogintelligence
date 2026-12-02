import { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState, Loading, PageTitle, Panel, TableEmpty } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { reportService } from "../services/reportService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

export default function ReportsPage() {
  const { selectedAnalysisId, analysisRuns, setSelectedAnalysisId } = useAppContext();
  const { notify } = useToast();
  const [downloading, setDownloading] = useState("");
  const load = useLoad(() => reportService.list(selectedAnalysisId), [selectedAnalysisId]);
  useEffect(() => { if (load.error) notify(load.error, "error"); }, [load.error, notify]);

  const download = async (format) => {
    if (!selectedAnalysisId || downloading) return;
    setDownloading(format);
    try {
      await reportService.download(selectedAnalysisId, format);
      notify(`${format.toUpperCase()} report for run #${selectedAnalysisId} downloaded.`);
      await load.reload();
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setDownloading("");
    }
  };
  const selectedRun = analysisRuns.find((run) => run.analysis_id === selectedAnalysisId);

  return <>
    <PageTitle title="Reports" description="Generate professional reports using persisted analysis, validation, anomaly, priority, and insight results." />
    {!selectedAnalysisId ? <div className="mb-5"><EmptyState title="Select an analysis run" description="Reports are generated for a completed run. Select one in the header or start analysis first." action={<Link className="primary-button" to="/analysis/configure">Configure analysis</Link>} /></div> : <Panel title={`Generate reports · Run #${selectedAnalysisId}`} description={`Dataset #${selectedRun?.dataset_id ?? "—"} · ${selectedRun?.status || "status unavailable"}`}>
      {selectedRun?.status !== "completed" ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The selected run must finish clustering before a report can be generated.</p> : <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-red-50 p-2 text-red-700"><FileText size={20} /></span><div><h3 className="font-semibold text-slate-800">PDF report</h3><p className="text-xs text-slate-500">Summary, data quality, configuration, findings, and methodology.</p></div></div><button className="primary-button mt-4" onClick={() => download("pdf")} disabled={Boolean(downloading)}><Download size={15} />{downloading === "pdf" ? "Generating PDF…" : "Generate and download PDF"}</button></div>
        <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><FileSpreadsheet size={20} /></span><div><h3 className="font-semibold text-slate-800">Excel workbook</h3><p className="text-xs text-slate-500">Executive summary, processed logs, clusters, anomalies, insights, and priorities.</p></div></div><button className="primary-button mt-4" onClick={() => download("excel")} disabled={Boolean(downloading)}><Download size={15} />{downloading === "excel" ? "Generating workbook…" : "Generate and download Excel"}</button></div>
      </div>}
    </Panel>}
    <div className="mt-5"><Panel title="Saved report history" description="Metadata for reports saved by the backend. Downloading a report creates a new saved report entry.">
      {load.loading && !load.data ? <Loading label="Loading saved report history…" /> : load.error ? <p className="text-sm text-red-700">{load.error}<button className="ml-2 underline" onClick={load.reload}>Retry</button></p> : <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Report ID</th><th className="px-3 py-2">Analysis run</th><th className="px-3 py-2">Dataset</th><th className="px-3 py-2">Format</th><th className="px-3 py-2">Generated</th></tr></thead><tbody className="divide-y divide-slate-100">{load.data?.length ? load.data.map((report) => <tr key={report.id}><td className="px-3 py-3 text-slate-700">#{report.id}</td><td className="px-3 py-3"><button className="font-medium text-blue-700 hover:underline" onClick={() => setSelectedAnalysisId(report.analysis_id)}>Run #{report.analysis_id}</button></td><td className="px-3 py-3 text-slate-600">#{report.dataset_id}</td><td className="px-3 py-3 uppercase text-slate-600">{report.report_type}</td><td className="whitespace-nowrap px-3 py-3 text-slate-500">{report.created_at ? new Date(report.created_at).toLocaleString() : "—"}</td></tr>) : <TableEmpty colSpan={5}>No reports have been generated yet.</TableEmpty>}</tbody></table></div>}
    </Panel></div>
  </>;
}
