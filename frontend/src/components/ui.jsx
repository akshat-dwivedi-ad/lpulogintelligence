import { LoaderCircle } from "lucide-react";

export function PageTitle({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
        {description && <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Panel({ title, description, action, children, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>{title && <h3 className="section-title">{title}</h3>}{description && <p className="mt-1 text-sm text-slate-500">{description}</p>}</div>
        {action}
      </div>}
      {children}
    </section>
  );
}

export function Loading({ label = "Loading data…" }) {
  return <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="animate-spin text-blue-700" size={18} />{label}</div>;
}

export function EmptyState({ title, description, action }) {
  return <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
    <p className="font-medium text-slate-800">{title}</p>
    <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>;
}

export function PriorityBadge({ value }) {
  const colors = {
    HIGH: "bg-red-50 text-red-700 ring-red-200",
    MEDIUM: "bg-amber-50 text-amber-800 ring-amber-200",
    LOW: "bg-slate-100 text-slate-600 ring-slate-200",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${colors[value] || colors.LOW}`}>{value || "—"}</span>;
}

export function StatusBadge({ value }) {
  const colors = {
    validated: "bg-emerald-50 text-emerald-700",
    completed: "bg-emerald-50 text-emerald-700",
    failed: "bg-red-50 text-red-700",
    processing: "bg-blue-50 text-blue-700",
    uploaded: "bg-amber-50 text-amber-800",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${colors[value] || "bg-slate-100 text-slate-600"}`}>{value || "unknown"}</span>;
}

export function MetricCard({ label, value, icon: Icon, help }) {
  return <div className="panel flex min-w-0 items-center justify-between gap-3">
    <div className="min-w-0"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 truncate text-2xl font-semibold text-slate-900">{value ?? "—"}</p>{help && <p className="mt-1 text-xs text-slate-400">{help}</p>}</div>
    {Icon && <div className="rounded-xl bg-blue-50 p-3 text-blue-700"><Icon size={20} /></div>}
  </div>;
}

export function TableEmpty({ colSpan, children = "No matching records." }) {
  return <tr><td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={colSpan}>{children}</td></tr>;
}
