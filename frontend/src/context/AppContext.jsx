import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { analysisService } from "../services/analysisService";
import { datasetService } from "../services/datasetService";
import { api, unwrap } from "../services/api";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [datasets, setDatasets] = useState([]);
  const [analysisRuns, setAnalysisRuns] = useState([]);
  const [selectedDatasetId, setSelectedDatasetIdState] = useState(
    () => Number(localStorage.getItem("lpu-selected-dataset")) || null,
  );
  const [selectedAnalysisId, setSelectedAnalysisIdState] = useState(
    () => Number(localStorage.getItem("lpu-selected-analysis")) || null,
  );
  const [databaseStatus, setDatabaseStatus] = useState("checking");
  const [loading, setLoading] = useState(true);

  const refreshDatasets = useCallback(async () => {
    const data = await datasetService.list();
    setDatasets(data);
    if (selectedDatasetId && !data.some((item) => item.id === selectedDatasetId)) {
      setSelectedDatasetIdState(null);
      setSelectedAnalysisIdState(null);
      localStorage.removeItem("lpu-selected-dataset");
      localStorage.removeItem("lpu-selected-analysis");
    }
    return data;
  }, [selectedDatasetId]);

  const setSelectedDatasetId = useCallback((value) => {
    const id = value ? Number(value) : null;
    setSelectedDatasetIdState(id);
    setSelectedAnalysisIdState(null);
    if (id) localStorage.setItem("lpu-selected-dataset", String(id));
    else localStorage.removeItem("lpu-selected-dataset");
    localStorage.removeItem("lpu-selected-analysis");
  }, []);

  const setSelectedAnalysisId = useCallback((value) => {
    const id = value ? Number(value) : null;
    setSelectedAnalysisIdState(id);
    if (id) localStorage.setItem("lpu-selected-analysis", String(id));
    else localStorage.removeItem("lpu-selected-analysis");
  }, []);

  const refreshRuns = useCallback(async () => {
    if (!selectedDatasetId) {
      setAnalysisRuns([]);
      setSelectedAnalysisId(null);
      return [];
    }
    const runs = await analysisService.runs(selectedDatasetId);
    setAnalysisRuns(runs);
    if (selectedAnalysisId && runs.some((run) => run.analysis_id === selectedAnalysisId)) {
      return runs;
    }
    const latest = runs.find((run) => run.status === "completed");
    setSelectedAnalysisId(latest?.analysis_id || null);
    return runs;
  }, [selectedDatasetId, selectedAnalysisId, setSelectedAnalysisId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      datasetService.list(),
      api.get("/health").then(unwrap),
    ])
      .then(([data, health]) => {
        if (!active) return;
        setDatasets(data);
        setDatabaseStatus(health.database);
        if (selectedDatasetId && !data.some((item) => item.id === selectedDatasetId)) {
          setSelectedDatasetId(null);
        }
      })
      .catch(() => {
        if (active) setDatabaseStatus("unavailable");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDatasetId, setSelectedDatasetId]);

  useEffect(() => {
    let active = true;
    refreshRuns().catch(() => {
      if (active) setAnalysisRuns([]);
    });
    return () => {
      active = false;
    };
  }, [refreshRuns]);

  const value = useMemo(
    () => ({
      datasets,
      analysisRuns,
      selectedDatasetId,
      selectedAnalysisId,
      selectedDataset: datasets.find((dataset) => dataset.id === selectedDatasetId) || null,
      selectedAnalysis: analysisRuns.find((run) => run.analysis_id === selectedAnalysisId) || null,
      databaseStatus,
      loading,
      setSelectedDatasetId,
      setSelectedAnalysisId,
      refreshDatasets,
      refreshRuns,
    }),
    [
      datasets,
      analysisRuns,
      selectedDatasetId,
      selectedAnalysisId,
      databaseStatus,
      loading,
      setSelectedDatasetId,
      setSelectedAnalysisId,
      refreshDatasets,
      refreshRuns,
    ],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useAppContext must be used inside AppProvider.");
  return value;
}
