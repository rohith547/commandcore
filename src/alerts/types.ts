export type AlertSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface AlertRecord {
  id: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  source?: string | null;
  jobId?: string | null;
  isRead: boolean;
  createdAt: Date;
  readAt?: Date | null;
  dedupKey?: string | null;
  dedupCount: number;
}

export interface CreateAlertInput {
  severity: AlertSeverity;
  title: string;
  message: string;
  source?: string;
  jobId?: string;
  /** If provided, duplicate alerts with this key within 5 minutes are merged */
  dedupKey?: string;
}
