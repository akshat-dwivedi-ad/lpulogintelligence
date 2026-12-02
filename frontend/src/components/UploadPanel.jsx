import { useRef, useState } from "react";
import { FileUp } from "lucide-react";

export default function UploadPanel({ onUpload, busy }) {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  return (
    <section className="panel">
      <div className="mb-4"><h2 className="section-title">Upload log workbooks</h2><p className="mt-1 text-sm text-slate-500">Add .xlsx or .xls files. Each workbook can contain multiple sheets.</p></div>
      <input ref={inputRef} type="file" accept=".xlsx,.xls" multiple className="hidden" onChange={(event) => setFiles(Array.from(event.target.files || []))} />
      <button onClick={() => inputRef.current?.click()} className="flex min-h-36 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 text-center hover:border-blue-400 hover:bg-blue-50/40">
        <FileUp className="mb-2 text-blue-700" size={25} /><span className="font-medium text-slate-800">{files.length ? `${files.length} file(s) selected` : "Choose Excel files"}</span><span className="mt-1 text-xs text-slate-500">{files.map((file) => file.name).join(", ") || "Maximum 50 MB per file"}</span>
      </button>
      <button disabled={!files.length || busy} onClick={() => onUpload(files)} className="primary-button mt-4">{busy ? "Uploading…" : "Upload and inspect"}</button>
    </section>
  );
}
