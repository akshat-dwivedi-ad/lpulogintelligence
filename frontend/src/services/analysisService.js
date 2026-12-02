import { api, unwrap } from "./api";

export const analysisService = {
  runs: async (datasetId) => unwrap(await api.get(`/analysis/datasets/${datasetId}/runs`)),
  start: async (datasetId, configuration) =>
    unwrap(await api.post(`/analysis/${datasetId}/clustering`, configuration, { timeout: 120000 })),
  compare: async (datasetId, configurations) =>
    unwrap(await api.post(`/analysis/${datasetId}/clustering/compare`, { configurations }, { timeout: 180000 })),
  summary: async (analysisId) => unwrap(await api.get(`/analysis/${analysisId}/summary`)),
  metrics: async (analysisId) => unwrap(await api.get(`/analysis/${analysisId}/metrics`)),
  runAnomalies: async (analysisId, configuration) =>
    unwrap(await api.post(`/analysis/${analysisId}/anomalies`, configuration, { timeout: 120000 })),
};
