import {
  Activity,
  BarChart3,
  Boxes,
  FileClock,
  FileSpreadsheet,
  FileUp,
  LayoutDashboard,
  ListFilter,
  PanelTop,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";

const links = [
  { label: "Overview", path: "/", icon: LayoutDashboard, end: true },
  { label: "Upload Logs", path: "/upload", icon: FileUp },
  { label: "Datasets", path: "/datasets", icon: FileSpreadsheet },
  { label: "Data Validation", path: "/validation", icon: ShieldCheck },
  { label: "Analysis Configuration", path: "/analysis/configure", icon: ListFilter },
  { label: "Analysis Results", path: "/analysis/results", icon: BarChart3 },
  { label: "Cluster Explorer", path: "/clusters", icon: Boxes },
  { label: "Anomalies and Issues", path: "/anomalies", icon: ShieldAlert },
  { label: "Log Explorer", path: "/logs", icon: PanelTop },
  { label: "Reports", path: "/reports", icon: FileClock },
];

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && <button className="fixed inset-0 z-40 bg-slate-950/30 md:hidden" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-200 bg-white px-4 py-5 transition-transform md:sticky md:top-0 md:z-20 md:h-screen md:w-64 md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="mb-7 flex items-center justify-between gap-3 px-2">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-700 p-2 text-white"><Activity size={20} /></div>
            <div><p className="font-semibold text-slate-900">LPU Intelligence</p><p className="text-xs text-slate-500">Log data platform</p></div>
          </div>
          <button className="rounded-md p-2 text-slate-500 hover:bg-slate-100 md:hidden" onClick={onClose} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {links.map(({ label, path, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              onClick={onClose}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
            >
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 border-t border-slate-100 px-3 pt-4 text-xs leading-5 text-slate-400">Institutional log analytics<br />Local deployment · v1.0</div>
      </aside>
    </>
  );
}
