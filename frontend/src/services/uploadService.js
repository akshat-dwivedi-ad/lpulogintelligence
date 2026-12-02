import { api, unwrap } from "./api";

export const uploadService = {
  upload: async (files, onProgress) => {
    const body = new FormData();
    files.forEach((file) => body.append("files", file));
    const response = await api.post("/datasets/upload", body, {
      onUploadProgress: (event) => onProgress?.(event.total ? event.loaded / event.total : 0),
    });
    return unwrap(response);
  },
};
