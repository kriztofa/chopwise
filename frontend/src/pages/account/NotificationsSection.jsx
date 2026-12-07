import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { api } from '../../lib/api';
import { Button, Card, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import { cn } from '../../lib/format';

const timeAgo = (d) => {
  const s = Math.round((Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
};

export default function NotificationsSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: async () => (await api.get('/me/notifications')).data });
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const readOne = useMutation({ mutationFn: (id) => api.post(`/me/notifications/${id}/read`), onSuccess: refresh });
  const readAll = useMutation({ mutationFn: () => api.post('/me/notifications/read-all'), onSuccess: refresh });

  if (q.isLoading) return <Card className="space-y-3 p-6">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</Card>;
  if (q.isError) return <ErrorState title="Couldn’t load notifications" error={q.error} onRetry={q.refetch} />;
  if (!q.data.data.length) return <EmptyState icon={Bell} title="No notifications yet" message="Order updates and offers will show up here." />;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-ink-100 px-6 py-4">
        <p className="font-bold">{q.data.meta.unreadCount} unread</p>
        <Button variant="ghost" size="sm" disabled={!q.data.meta.unreadCount} loading={readAll.isPending} onClick={() => readAll.mutate()}>Mark all as read</Button>
      </div>
      <ul className="divide-y divide-ink-100">
        {q.data.data.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => !n.readAt && readOne.mutate(n.id)} className={cn('flex w-full gap-3 px-6 py-4 text-left transition hover:bg-ink-50', !n.readAt && 'bg-brand-50/40')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-brand-500')} aria-hidden />
              <span className="flex-1">
                <span className="block font-semibold text-ink-900">{n.title}</span>
                <span className="block text-sm text-ink-600">{n.body}</span>
              </span>
              <span className="shrink-0 text-xs text-ink-400">{timeAgo(n.createdAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
