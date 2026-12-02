import { api, unwrap } from "./api";

export const dashboardService = {
  summary: async (params = {}) => unwrap(await api.get("/dashboard/summary", { params })),
};
