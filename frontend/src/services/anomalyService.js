import { api, unwrap } from "./api";

export const anomalyService = {
  list: async (analysisId, params = {}) =>
    unwrap(await api.get(`/analysis/${analysisId}/anomalies`, { params })),
  prioritySummary: async (analysisId) =>
    unwrap(await api.get(`/analysis/${analysisId}/priority-summary`)),
};
