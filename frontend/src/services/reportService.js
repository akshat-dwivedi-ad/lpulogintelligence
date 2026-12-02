import { api, saveDownload, unwrap } from "./api";

export const reportService = {
  list: async (analysisId) =>
    unwrap(await api.get("/reports", { params: analysisId ? { analysis_id: analysisId } : {} })),
  download: async (analysisId, format) => {
    const response = await api.get(`/reports/${analysisId}/${format}`, { responseType: "blob", timeout: 120000 });
    saveDownload(response.data, `lpu_analysis_${analysisId}.${format === "excel" ? "xlsx" : "pdf"}`);
  },
};
