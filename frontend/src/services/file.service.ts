import { api } from "@/lib/api-client";
import { MessageResponse } from "@/types/api";

export interface FileUploadResponse {
  bucket: string;
  path: string;
  content_type: string;
  size_bytes: number;
}

export interface SignedUrlResponse {
  path: string;
  signed_url: string;
  expires_in: number;
}

export const fileService = {
  upload: (file: File, folder = "documents") => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    return api.post<FileUploadResponse>("/files/upload", formData);
  },

  getSignedUrl: (path: string, expiresIn = 300) =>
    api.post<SignedUrlResponse>("/files/signed-url", {
      path,
      expires_in: expiresIn,
    }),

  remove: (path: string) =>
    api.delete<MessageResponse>("/files", { query: { path } }),
};

