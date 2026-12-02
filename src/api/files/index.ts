import { z } from 'zod';
import { apiClient } from '../auth';
import {
  storedFileListSchema,
  storedFileSchema,
  type StoredFile,
  type StoredFileListQuery,
  type StoredFileListResponse,
} from './contracts';

export * from './contracts';

const deleteResultSchema = z.object({ deleted: z.boolean() });

export async function listStoredFiles(
  query: StoredFileListQuery = {},
  signal?: AbortSignal,
): Promise<StoredFileListResponse> {
  return apiClient.get('/files', {
    schema: storedFileListSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      category: query.category || undefined,
      mimePrefix: query.mimePrefix || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

// AI modified: binary previews use the verified API client and a file ID from the scoped list.
export async function getFileContent(id: string, signal: AbortSignal) {
  const response = await apiClient.download(`/files/${encodeURIComponent(id)}/content`, { signal });
  return response.data;
}

export async function uploadStoredFile(
  file: File,
  options: {
    category?: string;
    authContext?: string;
    operationId?: string;
    signal?: AbortSignal;
    onProgress?: (percent: number) => void;
  } = {},
): Promise<StoredFile> {
  const formData = new FormData();
  formData.append('file', file);
  if (options.category) {
    formData.append('category', options.category);
  }
  return apiClient.post('/files/upload', formData, {
    schema: storedFileSchema,
    // AI modified: a queued upload belongs to the identity that selected the files.
    headers: {
      ...(options.authContext && { 'X-Auth-Context': options.authContext }),
      ...(options.operationId && { 'X-Operation-Id': options.operationId }),
    },
    signal: options.signal,
    onUploadProgress: (event) => {
      if (!options.onProgress) return;
      if (event.total && event.total > 0) {
        options.onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    },
  });
}

export async function deleteStoredFile(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/files/${encodeURIComponent(id)}`, {
    schema: deleteResultSchema,
  });
}

// Adapter compatible with SchemaForm's FormUploadField `upload` prop.
export function createBackendUploadHandler(category?: string) {
  return async (
    file: File,
    context: { signal: AbortSignal; onProgress: (percent: number) => void },
  ) => {
    const uploaded = await uploadStoredFile(file, {
      category,
      signal: context.signal,
      onProgress: context.onProgress,
    });
    return {
      id: uploaded.id,
      name: uploaded.originalName,
      url: uploaded.url,
      size: uploaded.sizeBytes,
      mimeType: uploaded.mimeType,
    };
  };
}

export const filesQueryKeys = {
  list: (context: string | undefined) => [context ?? '', 'system-files'] as const,
};
