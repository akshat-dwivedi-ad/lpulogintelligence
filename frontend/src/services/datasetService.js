import { api, unwrap } from "./api";

export const datasetService = {
  list: async () => unwrap(await api.get("/datasets")),
  get: async (id) => unwrap(await api.get(`/datasets/${id}`)),
  preview: async (id) => unwrap(await api.get(`/datasets/${id}/preview`)),
  sheets: async (id) => unwrap(await api.get(`/datasets/${id}/sheets`)),
  suggestions: async (id) => unwrap(await api.get(`/datasets/${id}/mapping-suggestions`)),
  validation: async (id) => unwrap(await api.get(`/datasets/${id}/validation`)),
  map: async (id, sheets) => unwrap(await api.post(`/datasets/${id}/mapping`, { sheets })),
  records: async (id, params) => unwrap(await api.get(`/datasets/${id}/records`, { params })),
};
