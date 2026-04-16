export type JobStatus = 'queued' | 'running' | 'success' | 'failed' | 'cancelled' | 'dead';

export interface JobRecord {
  id: string;
  actionType: string;
  status: JobStatus;
  input?: string | null;
  output?: string | null;
  errorMessage?: string | null;
  errorStack?: string | null;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
  startedAt?: Date | null;
  completedAt?: Date | null;
  durationMs?: number | null;
  triggeredBy: string;
  correlationId?: string | null;
}

export interface CreateJobInput {
  actionType: string;
  triggeredBy: string;
  input?: Record<string, unknown>;
  correlationId?: string;
  maxAttempts?: number;
}

export interface BullJobData {
  jobId: string;
  actionType: string;
  input: Record<string, unknown>;
  triggeredBy: string;
  correlationId?: string;
}

export interface JobListOptions {
  status?: JobStatus;
  limit?: number;
  offset?: number;
}
