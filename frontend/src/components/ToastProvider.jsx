import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((current) => current.filter((item) => item.id !== id)), []);
  const notify = useCallback(
    (message, type = "success") => {
      const id = `${Date.now()}-${Math.random()}`;
      setItems((current) => [...current, { id, message, type }]);
      window.setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );
  const value = useMemo(() => ({ notify }), [notify]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed right-4 top-4 z-[100] flex w-[min(92vw,24rem)] flex-col gap-2" aria-live="polite">
        {items.map((item) => {
          const Icon = item.type === "error" ? XCircle : item.type === "info" ? Info : CheckCircle2;
          return (
            <div key={item.id} className={`flex items-start gap-3 rounded-xl border bg-white p-3 shadow-lg ${item.type === "error" ? "border-red-200 text-red-800" : "border-slate-200 text-slate-800"}`}>
              <Icon size={18} className={item.type === "error" ? "text-red-600" : "text-blue-700"} />
              <p className="min-w-0 flex-1 text-sm">{item.message}</p>
              <button onClick={() => dismiss(item.id)} aria-label="Dismiss notification"><X size={16} /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider.");
  return context;
}
