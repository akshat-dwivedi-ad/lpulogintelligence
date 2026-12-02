import { Link } from "react-router-dom";
import { ArrowRight, Database } from "lucide-react";
import { EmptyState, PageTitle, StatusBadge, TableEmpty } from "../components/ui";
import { useAppContext } from "../context/AppContext";

export default function DatasetsPage() {
  const { datasets, setSelectedDatasetId } = useAppContext();
  return <>
    <PageTitle title="Datasets" description="Uploaded Excel workbooks and their current ingestion status." actions={<Link className="primary-button" to="/upload">Upload logs</Link>} />
    <section className="panel overflow-hidden p-0">
      {datasets.length === 0 ? <div className="p-5"><EmptyState title="No datasets yet" description="Upload an Excel workbook to inspect its sheets and create a validated dataset." action={<Link className="primary-button" to="/upload">Upload a workbook</Link>} /></div> : <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Dataset</th><th className="px-4 py-3">Source file</th><th className="px-4 py-3">Sheets</th><th className="px-4 py-3">Records</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Uploaded</th><th className="px-4 py-3"><span className="sr-only">Open</span></th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {datasets.map((dataset) => <tr key={dataset.id} className="hover:bg-slate-50">
              <td className="px-5 py-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-blue-50 p-2 text-blue-700"><Database size={17} /></span><span className="font-medium text-slate-800">{dataset.dataset_name}</span></div></td>
              <td className="max-w-64 truncate px-4 py-4 text-slate-600">{dataset.original_filename}</td>
              <td className="px-4 py-4 text-slate-600">{dataset.total_sheets}</td><td className="px-4 py-4 text-slate-600">{dataset.total_records}</td>
              <td className="px-4 py-4"><StatusBadge value={dataset.status} /></td>
              <td className="whitespace-nowrap px-4 py-4 text-slate-500">{dataset.created_at ? new Date(dataset.created_at).toLocaleString() : "—"}</td>
              <td className="px-4 py-4"><Link onClick={() => setSelectedDatasetId(dataset.id)} aria-label={`Open ${dataset.dataset_name}`} className="rounded-lg p-2 text-blue-700 hover:bg-blue-50" to={`/datasets/${dataset.id}`}><ArrowRight size={17} /></Link></td>
            </tr>)}
            {!datasets.length && <TableEmpty colSpan={7} />}
          </tbody>
        </table>
      </div>}
    </section>
  </>;
}
