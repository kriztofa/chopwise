import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useSocket } from '../../context/SocketContext';
import DeliveryMap from '../../components/map/DeliveryMap';
import { Card, Skeleton } from '../../components/ui';

const LIVE = ['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'];

/** Live map of the rider while the order is on its way. Positions come only from the rider's app. */
export default function LiveTracking({ order }) {
  const live = LIVE.includes(order.status);
  const socket = useSocket();
  const qc = useQueryClient();
  const key = ['order', order.id, 'tracking'];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get(`/orders/${order.id}/tracking`)).data.data, enabled: live, refetchInterval: live ? 30_000 : false });

  useEffect(() => {
    if (!socket || !live) return undefined;
    const join = () => socket.emit('order:join', { orderId: order.id });
    join();
    socket.on('connect', join);
    const onLocation = (e) => {
      if (e.orderId !== order.id) return;
      qc.setQueryData(key, (old) => old && ({
        ...old,
        rider: old.rider ? { ...old.rider, latitude: e.latitude, longitude: e.longitude, lastSeenAt: e.at } : old.rider,
        path: [...old.path, { latitude: e.latitude, longitude: e.longitude, at: e.at }],
      }));
    };
    socket.on('delivery:location', onLocation);
    return () => { socket.off('delivery:location', onLocation); socket.off('connect', join); socket.emit('order:leave', { orderId: order.id }); };
  }, [socket, live, order.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!live) return null;
  if (q.isLoading) return <Skeleton className="h-72" />;
  if (!q.data) return null;
  const t = q.data;
  const seen = t.rider?.lastSeenAt ? Math.round((Date.now() - new Date(t.rider.lastSeenAt).getTime()) / 60000) : null;
  return (
    <Card className="overflow-hidden">
      <DeliveryMap className="h-72 rounded-none border-0" restaurant={{ ...t.restaurant }} dropoff={{ ...t.dropoff, label: 'You' }}
        rider={t.rider?.latitude != null ? { latitude: t.rider.latitude, longitude: t.rider.longitude, label: t.rider.firstName } : null} path={t.path} />
      <p className="px-5 py-3 text-sm text-ink-500">
        {t.rider?.latitude == null ? 'Waiting for the rider’s location…' : seen != null && seen >= 2 ? `Rider’s location last updated ${seen} min ago.` : 'Live: the map moves as your rider does.'}
      </p>
    </Card>
  );
}
