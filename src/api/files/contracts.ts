import { z } from 'zod';

export const FILE_CATEGORIES = ['general', 'image', 'document'] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

export const storedFileSchema = z.object({
  id: z.string().min(1),
  storageDriver: z.string(),
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  sha256: z.string(),
  category: z.string(),
  uploaderId: z.string().nullable(),
  uploaderName: z.string(),
  url: z.string(),
  downloadUrl: z.string(),
  createdAt: z.string(),
});

export type StoredFile = z.infer<typeof storedFileSchema>;

export const storedFileListSchema = z.object({
  records: z.array(storedFileSchema),
  total: z.number().int().nonnegative(),
});

export type StoredFileListResponse = z.infer<typeof storedFileListSchema>;

export interface StoredFileListQuery {
  keyword?: string;
  category?: string;
  mimePrefix?: string;
  page?: number;
  pageSize?: number;
}
