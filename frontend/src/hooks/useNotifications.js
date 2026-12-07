import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function useUnreadCount() {
  const { status } = useAuth();
  const q = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => (await api.get('/me/notifications', { params: { unread: 'true', limit: 1 } })).data.meta.unreadCount,
    enabled: status === 'authenticated',
    refetchInterval: 120_000, // live pushes arrive over the socket; this is a fallback
  });
  return q.data ?? 0;
}
