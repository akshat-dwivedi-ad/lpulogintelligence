import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout";
import ErrorBoundary from "./components/ErrorBoundary";
import { ToastProvider } from "./components/ToastProvider";
import { AppProvider } from "./context/AppContext";
import { Loading } from "./components/ui";

const AnalysisConfigPage = lazy(() => import("./pages/AnalysisConfigPage"));
const AnalysisResultsPage = lazy(() => import("./pages/AnalysisResultsPage"));
const AnomaliesPage = lazy(() => import("./pages/AnomaliesPage"));
const ClustersPage = lazy(() => import("./pages/ClustersPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const DatasetDetailPage = lazy(() => import("./pages/DatasetDetailPage"));
const DatasetsPage = lazy(() => import("./pages/DatasetsPage"));
const LogsPage = lazy(() => import("./pages/LogsPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const UploadPage = lazy(() => import("./pages/UploadPage"));
const ValidationPage = lazy(() => import("./pages/ValidationPage"));

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <ToastProvider>
          <ErrorBoundary>
            <Suspense fallback={<Loading label="Loading workspace page…" />}>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="upload" element={<UploadPage />} />
                  <Route path="datasets" element={<DatasetsPage />} />
                  <Route path="datasets/:datasetId" element={<DatasetDetailPage />} />
                  <Route path="validation" element={<ValidationPage />} />
                  <Route path="analysis/configure" element={<AnalysisConfigPage />} />
                  <Route path="analysis/results" element={<AnalysisResultsPage />} />
                  <Route path="clusters" element={<ClustersPage />} />
                  <Route path="anomalies" element={<AnomaliesPage />} />
                  <Route path="logs" element={<LogsPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </ToastProvider>
      </AppProvider>
    </BrowserRouter>
  );
}
