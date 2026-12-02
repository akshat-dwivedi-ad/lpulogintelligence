import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronLeft, FileSpreadsheet } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { EmptyState, Loading, PageTitle, Panel, StatusBadge } from "../components/ui";
import { datasetService } from "../services/datasetService";
import { useLoad } from "../hooks/useLoad";
import { useToast } from "../components/ToastProvider";
import { useAppContext } from "../context/AppContext";

const CANONICAL_FIELDS = ["", "timestamp", "message", "severity", "source", "user"];

export default function DatasetDetailPage() {
  const { datasetId } = useParams();
  const id = Number(datasetId);
  const navigate = useNavigate();
  const { notify } = useToast();
  const { datasets, setSelectedDatasetId, refreshDatasets } = useAppContext();
  const result = useLoad(async () => {
    const [dataset, preview, suggestions] = await Promise.all([
      datasetService.get(id),
      datasetService.preview(id),
      datasetService.suggestions(id),
    ]);
    return { dataset, preview, suggestions };
  }, [id]);
  const [activeSheet, setActiveSheet] = useState("");
  const [mappings, setMappings] = useState({});
  const [saving, setSaving] = useState(false);
  const data = result.data;
  const sheet = data?.preview.find((item) => item.sheet_name === activeSheet) || data?.preview[0];
  const hasMessage = useMemo(
    () => Object.values(mappings).some((mapping) => Object.values(mapping).includes("message")),
    [mappings],
  );

  useEffect(() => {
    if (!data) return;
    setSelectedDatasetId(id);
    setActiveSheet(data.preview[0]?.sheet_name || "");
    const proposed = {};
    for (const sheetInfo of data.preview) {
      proposed[sheetInfo.sheet_name] = {};
      for (const column of sheetInfo.columns) {
        const suggestion = data.suggestions.find((item) => item.sheet_name === sheetInfo.sheet_name && item.original_column_name === column.original_column_name);
        proposed[sheetInfo.sheet_name][column.original_column_name] = suggestion?.suggested_standard_field || "";
      }
    }
    setMappings(proposed);
  }, [data, id, setSelectedDatasetId]);

  const setMapping = (sheetName, originalColumn, standardField) => {
    setMappings((current) => {
      const next = { ...current, [sheetName]: { ...current[sheetName] } };
      for (const name of Object.keys(next[sheetName])) {
        if (name !== originalColumn && standardField && next[sheetName][name] === standardField) next[sheetName][name] = "";
      }
      next[sheetName][originalColumn] = standardField;
      return next;
    });
  };

  const confirm = async () => {
    if (!hasMessage || saving) return;
    setSaving(true);
    try {
      const payload = Object.entries(mappings).map(([sheet_name, columns]) => ({
        sheet_name,
        mappings: Object.entries(columns)
          .filter(([, standard_field]) => standard_field)
          .map(([original_column_name, standard_field]) => ({ original_column_name, standard_field })),
      }));
      const response = await datasetService.map(id, payload);
      await refreshDatasets();
      notify(`${response.validation.valid_rows} records passed preprocessing validation.`);
      navigate(`/validation?dataset=${id}`);
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (result.loading && !data) return <Loading label="Inspecting workbook sheets…" />;
  if (result.error) return <><PageTitle title="Dataset preview" /><div role="alert" className="panel text-sm text-red-700">{result.error}<button className="ml-3 font-medium underline" onClick={result.reload}>Retry</button></div></>;
  if (!data || !sheet) return <EmptyState title="Workbook has no visible sheets" description="The uploaded workbook did not contain sheets with columns to preview." />;

  return <>
    <PageTitle title={data.dataset.dataset_name} description={`${data.dataset.original_filename} · ${(data.dataset.file_size / 1024).toFixed(0)} KB · ${data.dataset.total_sheets} sheet(s) · ${data.dataset.total_records} source rows`} actions={<Link className="secondary-button" to="/datasets"><ChevronLeft size={16} />All datasets</Link>} />
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <FileSpreadsheet size={20} className="text-blue-700" /><span className="text-sm font-medium text-slate-700">Dataset status</span><StatusBadge value={data.dataset.status} />
      {datasets.find((item) => item.id === id)?.status === "validated" && <span className="text-xs text-emerald-700"><CheckCircle2 size={15} className="mr-1 inline" />Records are eligible for analysis</span>}
    </div>
    <Panel title="Workbook preview and mapping" description="Review sample values and missing data, then confirm a mapping for each sheet. Low-confidence suggestions remain unmapped.">
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Workbook sheets">
        {data.preview.map((item) => <button key={item.sheet_name} role="tab" aria-selected={sheet.sheet_name === item.sheet_name} onClick={() => setActiveSheet(item.sheet_name)} className={`rounded-lg px-3 py-2 text-sm ${sheet.sheet_name === item.sheet_name ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{item.sheet_name} <span className="ml-1 opacity-70">({item.row_count})</span></button>)}
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Original column</th><th className="px-3 py-2">Detected type / missing</th><th className="px-3 py-2">Sample values</th><th className="px-3 py-2">Suggested mapping</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {sheet.columns.map((column) => {
              const suggestion = data.suggestions.find((item) => item.sheet_name === sheet.sheet_name && item.original_column_name === column.original_column_name);
              const value = mappings[sheet.sheet_name]?.[column.original_column_name] || "";
              return <tr key={column.original_column_name}>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-800">{column.original_column_name}</td>
                <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{column.detected_type} · {column.missing_percentage}% missing</td>
                <td className="max-w-64 px-3 py-3 text-xs text-slate-600">{column.sample_values.map((sample) => String(sample)).join(" · ") || "No non-empty sample values"}</td>
                <td className="min-w-52 px-3 py-3">
                  <select className="field-control" value={value} onChange={(event) => setMapping(sheet.sheet_name, column.original_column_name, event.target.value)} aria-label={`Map ${column.original_column_name}`}>
                    {CANONICAL_FIELDS.map((field) => <option key={field || "ignore"} value={field} disabled={Boolean(field && field !== value && Object.entries(mappings[sheet.sheet_name] || {}).some(([name, assigned]) => name !== column.original_column_name && assigned === field))}>{field || "Ignore / unmapped"}</option>)}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">{suggestion?.reason || "No confident automatic suggestion"}{suggestion?.confidence > 0 ? ` · ${Math.round(suggestion.confidence * 100)}%` : ""}</p>
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-6">
        <h4 className="mb-2 text-sm font-semibold text-slate-800">Sample records</h4>
        <div className="overflow-x-auto rounded-lg border border-slate-200"><table className="min-w-full text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{sheet.columns.map((column) => <th className="px-3 py-2" key={column.original_column_name}>{column.original_column_name}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{sheet.sample_records.map((record, rowIndex) => <tr key={rowIndex}>{sheet.columns.map((column) => <td className="max-w-64 px-3 py-2 text-slate-600" key={column.original_column_name}>{String(record[column.original_column_name] ?? "—")}</td>)}</tr>)}</tbody></table></div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${hasMessage ? "text-emerald-700" : "text-amber-700"}`}>{hasMessage ? "Required message field is mapped." : "Map at least one column to the required message field."}</p>
        <button className="primary-button" disabled={!hasMessage || saving} onClick={confirm}>{saving ? "Validating records…" : "Confirm mapping and validate"}</button>
      </div>
    </Panel>
  </>;
}
