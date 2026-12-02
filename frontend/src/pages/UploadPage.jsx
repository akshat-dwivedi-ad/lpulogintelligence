import { useRef, useState } from "react";
import { FileSpreadsheet, FileUp, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { EmptyState, PageTitle } from "../components/ui";
import { useAppContext } from "../context/AppContext";
import { useToast } from "../components/ToastProvider";
import { uploadService } from "../services/uploadService";

const MAX_FILE_SIZE = Number(import.meta.env.VITE_MAX_UPLOAD_SIZE_MB || 50) * 1024 * 1024;
const validFile = (file) => /\.(xlsx|xls)$/i.test(file.name);
const sizeText = (size) => size > 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;

export default function UploadPage() {
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { notify } = useToast();
  const { refreshDatasets, setSelectedDatasetId } = useAppContext();
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const addFiles = (selectedFiles) => {
    const accepted = [];
    for (const file of selectedFiles) {
      if (!validFile(file)) notify(`${file.name}: select an .xlsx or .xls workbook.`, "error");
      else if (file.size > MAX_FILE_SIZE) notify(`${file.name} exceeds the ${Math.round(MAX_FILE_SIZE / 1024 / 1024)} MB per-file limit.`, "error");
      else accepted.push(file);
    }
    setFiles((current) => [...current, ...accepted.filter((file) => !current.some((item) => item.name === file.name && item.size === file.size))]);
  };

  const submit = async () => {
    if (!files.length || uploading) return;
    setUploading(true);
    setProgress(0);
    try {
      const created = await uploadService.upload(files, setProgress);
      await refreshDatasets();
      if (created.length) {
        setSelectedDatasetId(created[0].id);
        notify(`${created.length} workbook${created.length === 1 ? "" : "s"} uploaded. Review the sheet mappings next.`);
        navigate(`/datasets/${created[0].id}`);
      }
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setUploading(false);
    }
  };

  return <>
    <PageTitle title="Upload log workbooks" description="Import one or more Excel workbooks. Files are stored locally and inspected sheet by sheet." />
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
      <section className="panel">
        <input ref={inputRef} type="file" accept=".xlsx,.xls" multiple className="sr-only" onChange={(event) => { addFiles(Array.from(event.target.files || [])); event.target.value = ""; }} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(Array.from(event.dataTransfer.files || [])); }}
          className={`flex min-h-64 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 text-center transition-colors ${dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40"}`}
          aria-label="Drop Excel files or choose files"
        >
          <div className="mb-3 rounded-full bg-blue-100 p-3 text-blue-700"><FileUp size={24} /></div>
          <span className="font-semibold text-slate-800">Drop workbooks here or browse</span>
          <span className="mt-2 text-sm text-slate-500">Excel .xlsx and .xls · up to {Math.round(MAX_FILE_SIZE / 1024 / 1024)} MB per file</span>
          <span className="mt-1 text-xs text-slate-400">Multiple workbooks and sheets are supported</span>
        </button>
        {files.length > 0 ? <div className="mt-5 space-y-2">
          {files.map((file, index) => <div key={`${file.name}-${file.size}-${index}`} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-3">
            <FileSpreadsheet size={19} className="shrink-0 text-emerald-700" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{file.name}</p><p className="text-xs text-slate-500">{sizeText(file.size)}</p></div>
            <button disabled={uploading} onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${file.name}`} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={17} /></button>
          </div>)}
        </div> : <div className="mt-5"><EmptyState title="No files selected" description="Choose supported Excel workbooks to begin. The backend validates file contents after upload." /></div>}
        {uploading && <div className="mt-5"><div className="mb-1 flex justify-between text-xs text-slate-500"><span>Uploading and inspecting workbooks</span><span>{Math.round(progress * 100)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div></div>}
        <button className="primary-button mt-5" onClick={submit} disabled={!files.length || uploading}>{uploading ? "Uploading…" : "Upload and inspect"}</button>
      </section>
      <section className="panel h-fit">
        <h3 className="section-title">What happens next</h3>
        <ol className="mt-4 space-y-4 text-sm">
          {["Workbook structure and sheets are inspected.", "The system suggests canonical field mappings.", "You review uncertain suggestions and confirm the message field.", "Validation summarizes dropped, duplicate, and invalid rows."].map((step, index) => <li className="flex gap-3" key={step}><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">{index + 1}</span><span className="pt-0.5 text-slate-600">{step}</span></li>)}
        </ol>
        <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">Uploaded workbook contents remain in local storage. No external AI service receives log data.</p>
      </section>
    </div>
  </>;
}
