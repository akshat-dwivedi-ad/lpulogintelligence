import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import Sidebar from "./Sidebar";

const titles = {
  "/": "Overview",
  "/upload": "Upload Logs",
  "/datasets": "Datasets",
  "/validation": "Data Validation",
  "/analysis/configure": "Analysis Configuration",
  "/analysis/results": "Analysis Results",
  "/clusters": "Cluster Explorer",
  "/anomalies": "Anomalies and Issues",
  "/logs": "Log Explorer",
  "/reports": "Reports",
};

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const title = titles[location.pathname] || (location.pathname.startsWith("/datasets/") ? "Dataset Preview and Mapping" : "Analysis");
  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="min-w-0 flex-1">
        <Header title={title} onMenuClick={() => setSidebarOpen(true)} />
        <div className="mx-auto max-w-[1600px] px-4 py-6 md:px-8 md:py-8"><Outlet /></div>
      </main>
    </div>
  );
}
