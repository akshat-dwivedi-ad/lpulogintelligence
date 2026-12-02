import { Database, FileSpreadsheet, ShieldCheck } from "lucide-react";
import UploadPanel from "../components/UploadPanel";
import MappingPanel from "../components/MappingPanel";

function Stat({ label, value, icon: Icon }) {
  return <div className="panel flex items-center justify-between"><div><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p></div><div className="rounded-xl bg-blue-50 p-3 text-blue-700"><Icon size={21} /></div></div>;
}

export default function Dashboard({ datasets, selected, setSelected, onUpload, busy, validation, setValidation, onError }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Datasets" value={datasets.length} icon={Database} />
        <Stat label="Uploaded workbooks" value={datasets.length} icon={FileSpreadsheet} />
        <Stat label="Validated" value={datasets.filter((item) => item.status === "validated").length} icon={ShieldCheck} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.5fr)]">
        <UploadPanel onUpload={onUpload} busy={busy} />
        <section className="panel">
          <div className="mb-4"><h2 className="section-title">Recent datasets</h2><p className="mt-1 text-sm text-slate-500">Choose a workbook to inspect and map its columns.</p></div>
          {datasets.length === 0 ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">No datasets uploaded yet.</p> : <div className="divide-y divide-slate-100">
            {datasets.map((dataset) => <button onClick={() => { setSelected(dataset); setValidation(null); }} key={dataset.id} className={`flex w-full items-center justify-between gap-4 rounded-lg px-3 py-3 text-left hover:bg-slate-50 ${selected?.id === dataset.id ? "bg-blue-50/70" : ""}`}>
              <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800">{dataset.original_filename}</span><span className="text-xs text-slate-500">{dataset.total_sheets} sheets · {dataset.total_records} rows</span></span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{dataset.status}</span>
            </button>)}
          </div>}
        </section>
      </div>
      {selected && <MappingPanel key={selected.id} dataset={selected} onSaved={(result) => { setValidation(result); setSelected({ ...selected, status: "validated" }); }} onError={onError} />}
      {validation && <section className="panel"><div className="mb-4 flex items-center justify-between"><h2 className="section-title">Validation summary</h2><span className={`rounded-full px-3 py-1 text-xs font-medium ${validation.overall_status === "valid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{validation.overall_status}</span></div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["Rows detected", validation.total_rows], ["Valid records", validation.valid_rows], ["Empty rows", validation.empty_rows], ["Duplicates", validation.duplicate_rows], ["Missing messages", validation.missing_messages], ["Invalid timestamps", validation.invalid_timestamps]].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold text-slate-800">{value}</p></div>)}</div>
        {validation.mapping_warnings.length > 0 && <ul className="mt-4 list-inside list-disc text-sm text-amber-800">{validation.mapping_warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
      </section>}
    </div>
  );
}
