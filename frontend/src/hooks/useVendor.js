import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';

export const useVendorRestaurant = () =>
  useQuery({ queryKey: ['vendor', 'restaurant'], queryFn: async () => (await api.get('/vendor/restaurant')).data.data });

export const useVendorOrders = (queue, page = 1) =>
  useQuery({
    queryKey: ['vendor', 'orders', queue, page],
    queryFn: async () => (await api.get('/vendor/orders', { params: { queue, page } })).data,
    refetchInterval: queue === 'history' ? false : 30_000, // sockets push changes; this is a safety net
  });

/** Live updates for the vendor area: new orders chime + toast, status changes refresh lists. */
export function useVendorLive() {
  const socket = useSocket();
  const qc = useQueryClient();
  const toast = useToast();
  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => { qc.invalidateQueries({ queryKey: ['vendor', 'orders'] }); qc.invalidateQueries({ queryKey: ['vendor', 'reports'] }); };
    const onNew = (e) => {
      refresh();
      toast({ tone: 'success', title: `New order ${e.code}`, message: 'Accept it in Orders → Incoming.', duration: 10000 });
      try {
        const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.25);
      } catch { /* audio blocked until the user interacts */ }
    };
    socket.on('order:new', onNew);
    socket.on('order:status', refresh);
    return () => { socket.off('order:new', onNew); socket.off('order:status', refresh); };
  }, [socket, qc, toast]);
}
