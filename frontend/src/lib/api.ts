import axios, { AxiosError } from 'axios';

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errorCode?: string;
  traceId?: string;
  timestamp?: string;
  errors?: Record<string, string>;
}

export interface ActuatorComponentHealth {
  status: string;
  details?: Record<string, unknown>;
}

export interface ActuatorHealthResponse {
  status: 'UP' | 'DOWN' | 'OUT_OF_SERVICE' | 'UNKNOWN' | string;
  components?: Record<string, ActuatorComponentHealth>;
}

export type CanvasPhase = 'LOADING' | 'ACTIVE';

export interface CanvasFrameMessage {
  seq: number;
  phase: CanvasPhase | string;
  balanceDisplay: string;
  targetX: number;
  targetY: number;
  targetWidth: number;
  targetHeight: number;
  targetColor: string;
  serverEpochMicros: number;
  corrupted: boolean;
}

export interface RecordCanvasInteractionRequest {
  sessionId: string;
  sequenceNum: number;
  actionType: string;
  dragDeltaX: number;
  latencyMs: number;
  boundaryStatus: string;
}

export interface CanvasInteractionRecord {
  id: string;
  sessionId: string;
  sequenceNum: number;
  actionType: string;
  dragDeltaX: number;
  latencyMs: number;
  boundaryStatus: string;
  createdAt: string;
}

export interface CreateTransactionRequest {
  amount: number;
  currency: string;
  description: string;
}

export interface TransactionChallengeResponse {
  id: string;
  externalTxRef: string;
  status: string;
  challengeNonce: string;
  serverTimestampMicros: number;
  salt: string;
  amount: number;
  currency: string;
}

export interface TransactionResponse {
  id: string;
  externalTxRef: string;
  status: string;
  amount: number;
  currency: string;
  description: string;
  nonceConsumed: boolean;
  updatedAt: string;
}

export interface ReplayAuditEventResponse {
  id: string;
  transactionId: string;
  eventType:
    | 'CHALLENGE_ISSUED'
    | 'SECURE_UPDATE_COMMITTED'
    | 'REPLAY_REJECTED'
    | 'VULNERABLE_REPLAY_ACCEPTED'
    | 'NONCE_MISMATCH'
    | 'STALE_TIMESTAMP'
    | 'INVALID_MAC'
    | string;
  maskedHmac: string;
  httpStatus: number;
  detail: string;
  createdAt: string;
}

export interface SignedTransactionHeaders {
  'X-Frugal-Mac': string;
  'X-Frugal-Timestamp': string;
  'X-Challenge-Nonce': string;
}

/** Shared Axios client targeting Spring Boot REST APIs and Actuator endpoints via Vite proxy. */
export const apiClient = axios.create({
  baseURL: '',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/** Extracts an RFC 7807 ProblemDetail payload from an Axios error if available. */
export function parseProblemDetail(error: unknown): ProblemDetail | null {
  if (!axios.isAxiosError(error)) {
    return null;
  }
  const axiosErr = error as AxiosError<ProblemDetail>;
  if (axiosErr.response?.data && typeof axiosErr.response.data === 'object') {
    return axiosErr.response.data;
  }
  return null;
}

/** Produces a concise user-facing error message preferring RFC 7807 ProblemDetail.detail. */
export function extractApiErrorMessage(error: unknown): string {
  const problem = parseProblemDetail(error);
  if (problem?.detail) {
    return problem.traceId
      ? `${problem.detail} (traceId: ${problem.traceId})`
      : problem.detail;
  }
  if (problem?.title) {
    return problem.title;
  }
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out contacting backend service.';
    }
    if (!error.response) {
      return 'Backend service unreachable. Verify Spring Boot is running on port 8080.';
    }
    return `HTTP ${error.response.status}: ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred.';
}

export async function fetchActuatorHealth(): Promise<ActuatorHealthResponse> {
  const { data } = await apiClient.get<ActuatorHealthResponse>('/actuator/health');
  return data;
}

export async function fetchCanvasState(): Promise<CanvasFrameMessage> {
  const { data } = await apiClient.get<CanvasFrameMessage>('/api/v1/canvas/state');
  return data;
}

export async function triggerCanvasCorruption(
  balanceDisplay = '1e+7',
): Promise<CanvasFrameMessage> {
  const { data } = await apiClient.post<CanvasFrameMessage>('/api/v1/canvas/corrupt', null, {
    params: { balanceDisplay },
  });
  return data;
}

export async function recordCanvasInteraction(
  payload: RecordCanvasInteractionRequest,
): Promise<CanvasInteractionRecord> {
  const { data } = await apiClient.post<CanvasInteractionRecord>(
    '/api/v1/canvas/interactions',
    payload,
  );
  return data;
}

export async function fetchCanvasInteractions(): Promise<CanvasInteractionRecord[]> {
  const { data } = await apiClient.get<CanvasInteractionRecord[]>('/api/v1/canvas/interactions');
  return data;
}

export async function fetchReplayAudit(): Promise<ReplayAuditEventResponse[]> {
  const { data } = await apiClient.get<ReplayAuditEventResponse[]>('/api/v1/transactions/audit');
  return data;
}

export async function initiateTransactionChallenge(
  payload: CreateTransactionRequest,
): Promise<TransactionChallengeResponse> {
  const { data } = await apiClient.post<TransactionChallengeResponse>(
    '/api/v1/transactions',
    payload,
  );
  return data;
}

export async function submitSignedTransactionUpdate(
  id: string,
  rawBody: string,
  headers: SignedTransactionHeaders,
  vulnerable = false,
): Promise<TransactionResponse> {
  const endpoint = vulnerable
    ? `/api/v1/vulnerable-transactions/${id}`
    : `/api/v1/transactions/${id}`;
  const { data } = await apiClient.put<TransactionResponse>(endpoint, rawBody, {
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
  return data;
}
