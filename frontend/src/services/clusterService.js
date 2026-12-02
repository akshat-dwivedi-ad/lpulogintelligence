import { api, unwrap } from "./api";

export const clusterService = {
  list: async (analysisId) => unwrap(await api.get(`/analysis/${analysisId}/clusters`)),
};
