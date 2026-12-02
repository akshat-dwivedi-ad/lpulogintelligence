import { api, unwrap } from "./api";

export const insightService = {
  list: async (analysisId) => unwrap(await api.get(`/analysis/${analysisId}/insights`)),
};
