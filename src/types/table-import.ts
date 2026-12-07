export interface ImportColumn {
  key: string;
  label: string;
  english: string;
  optional?: boolean;
}
export interface BatchReport {
  total: number;
  created: number;
  failed: number;
  errors: { rowNumber: number; field?: string; message: string }[];
  credentials?: { username: string; temporaryPassword: string; tempPasswordExpiresAt: string }[];
}
