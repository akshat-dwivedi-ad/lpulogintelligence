import { useEffect } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState, Loading, MetricCard, PageTitle, Panel } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { datasetService } from "../services/datasetService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";

export default function ValidationPage() {
  const [params] = useSearchParams();
  const { selectedDatasetId, setSelectedDatasetId } = useAppContext();
  const requestedId = Number(params.get("dataset")) || selectedDatasetId;
  const { notify } = useToast();
  const request = useLoad(
    () => requestedId ? datasetService.validation(requestedId) : Promise.resolve(null),
    [requestedId],
  );
  useEffect(() => {
    if (requestedId) setSelectedDatasetId(requestedId);
    if (request.error) notify(request.error, "error");
  }, [requestedId, setSelectedDatasetId, request.error, notify]);
  const result = request.data;

  if (!requestedId) return <><PageTitle title="Data validation" /><EmptyState title="Select a dataset first" description="Upload a workbook and confirm its field mapping to generate quality validation results." action={<Link className="primary-button" to="/upload">Upload logs</Link>} /></>;
  if (request.loading && !result) return <Loading label="Loading validation summary…" />;
  if (!result) return <><PageTitle title="Data validation" /><div role="alert" className="panel text-sm text-red-700">{request.error}<button className="ml-3 underline" onClick={request.reload}>Retry</button></div></>;

  const good = result.overall_status === "valid";
  const cards = [
    ["Rows detected", result.total_rows],
    ["Valid records", result.valid_rows],
    ["Empty rows", result.empty_rows],
    ["Duplicates", result.duplicate_rows],
    ["Missing messages", result.missing_messages],
    ["Invalid timestamps", result.invalid_timestamps],
  ];
  return <>
    <PageTitle title="Data validation" description={`Quality assessment for dataset ${requestedId}. Analysis is available only when at least one usable message record is present.`} actions={good ? <Link className="primary-button" to="/analysis/configure">Configure analysis <ArrowRight size={16} /></Link> : null} />
    <div className={`mb-5 flex items-start gap-3 rounded-xl border p-4 ${good ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
      {good ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
      <div><p className="font-semibold">Validation {good ? "passed" : "blocked"}</p><p className="mt-1 text-sm">{good ? "Usable messages are available. Review warnings before running analysis." : "Map a usable message field and correct blocking data issues before continuing."}</p></div>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label, value]) => <MetricCard key={label} label={label} value={value} />)}</div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <Panel title="Missing optional fields">
        <div className="divide-y divide-slate-100">{Object.entries(result.missing_optional_fields || {}).map(([field, count]) => <div key={field} className="flex justify-between py-3 text-sm"><span className="text-slate-600">{field}</span><span className="font-medium text-slate-800">{count}</span></div>)}</div>
      </Panel>
      <Panel title="Mapping and data warnings">
        {result.mapping_warnings?.length ? <ul className="space-y-3">{result.mapping_warnings.map((warning, index) => <li className="flex gap-2 text-sm text-amber-800" key={`${warning}-${index}`}><AlertTriangle size={16} className="mt-0.5 shrink-0" />{warning}</li>)}</ul> : <p className="text-sm text-slate-500">No mapping or preprocessing warnings were reported.</p>}
      </Panel>
    </div>
  </>;
}
