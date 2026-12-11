import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchReplayAudit,
  initiateTransactionChallenge,
  type CreateTransactionRequest,
  type ReplayAuditEventResponse,
  type TransactionChallengeResponse,
} from '@/lib/api';

export const REPLAY_AUDIT_QUERY_KEY = ['replay', 'audit'] as const;

export function useReplayAudit(pollingEnabled: boolean) {
  return useQuery<ReplayAuditEventResponse[]>({
    queryKey: REPLAY_AUDIT_QUERY_KEY,
    queryFn: fetchReplayAudit,
    refetchInterval: pollingEnabled ? 2000 : false,
    retry: false,
  });
}

export function useInitiateChallenge() {
  const queryClient = useQueryClient();

  return useMutation<TransactionChallengeResponse, Error, CreateTransactionRequest>({
    mutationFn: (payload) => initiateTransactionChallenge(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REPLAY_AUDIT_QUERY_KEY });
    },
  });
}
