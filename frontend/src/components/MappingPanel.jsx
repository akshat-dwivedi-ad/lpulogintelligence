import { useEffect, useState } from "react";
import { Check, Eye } from "lucide-react";
import { api } from "../services/api";

const FIELDS = ["", "timestamp", "message", "severity", "source", "user"];

export default function MappingPanel({ dataset, onSaved, onError }) {
  const [preview, setPreview] = useState([]);
  const [mappings, setMappings] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.preview(dataset.id), api.suggestions(dataset.id)])
      .then(([sheets, suggestions]) => {
        if (!active) return;
        setPreview(sheets);
        const proposed = {};
        for (const sheet of sheets) {
          proposed[sheet.sheet_name] = {};
          for (const column of sheet.columns) {
            const suggestion = suggestions.find((item) => item.sheet_name === sheet.sheet_name && item.original_column_name === column.original_column_name);
            proposed[sheet.sheet_name][column.original_column_name] = suggestion?.suggested_standard_field || "";
          }
        }
        setMappings(proposed);
      })
      .catch(onError);
    return () => { active = false; };
  }, [dataset.id, onError]);

  const change = (sheet, column, value) => {
    setMappings((current) => {
      const next = { ...current, [sheet]: { ...current[sheet] } };
      for (const key of Object.keys(next[sheet])) if (key !== column && next[sheet][key] === value && value) next[sheet][key] = "";
      next[sheet][column] = value;
      return next;
    });
  };
  const save = async () => {
    setBusy(true);
    try {
      const sheets = Object.entries(mappings).map(([sheet_name, columns]) => ({
        sheet_name,
        mappings: Object.entries(columns).filter(([, standard_field]) => standard_field).map(([original_column_name, standard_field]) => ({ original_column_name, standard_field })),
      }));
      const result = await api.map(dataset.id, sheets);
      onSaved(result.validation);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <div className="mb-5 flex items-start gap-3"><Eye className="mt-0.5 text-blue-700" size={19} /><div><h2 className="section-title">Review columns · {dataset.original_filename}</h2><p className="mt-1 text-sm text-slate-500">Check suggestions before standardizing. Message is required; other fields may stay unmapped.</p></div></div>
      <div className="space-y-6">
        {preview.map((sheet) => (
          <div key={sheet.sheet_name}>
            <h3 className="mb-2 text-sm font-semibold text-slate-800">{sheet.sheet_name} <span className="font-normal text-slate-400">· {sheet.row_count} rows</span></h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Original column</th><th className="px-3 py-2">Type / sample</th><th className="px-3 py-2">Canonical field</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {sheet.columns.map((column) => <tr key={column.original_column_name}>
                    <td className="px-3 py-3 font-medium text-slate-800">{column.original_column_name}</td>
                    <td className="px-3 py-3 text-xs text-slate-500">{column.detected_type} · {column.missing_percentage}% missing<br />{column.sample_values.slice(0, 2).join(" · ")}</td>
                    <td className="px-3 py-3"><select className="field-control max-w-48" value={mappings[sheet.sheet_name]?.[column.original_column_name] || ""} onChange={(event) => change(sheet.sheet_name, column.original_column_name, event.target.value)}>{FIELDS.map((field) => <option value={field} key={field}>{field || "Leave unmapped"}</option>)}</select></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      <button onClick={save} disabled={busy || !preview.length} className="primary-button mt-5"><Check size={16} />{busy ? "Validating…" : "Confirm mapping and validate"}</button>
    </section>
  );
}
