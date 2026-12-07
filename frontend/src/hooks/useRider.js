import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';

export const useRiderMe = () =>
  useQuery({ queryKey: ['rider', 'me'], queryFn: async () => (await api.get('/rider/me')).data.data, refetchInterval: 15_000 });

/** New offers arrive over the socket with a chime; the 15 s poll is a safety net. */
export function useRiderLive() {
  const socket = useSocket();
  const qc = useQueryClient();
  const toast = useToast();
  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => qc.invalidateQueries({ queryKey: ['rider'] });
    const onOffer = () => {
      refresh();
      toast({ tone: 'success', title: 'New delivery request', message: 'Accept it on your Home screen before it expires.', duration: 8000 });
      try {
        const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 660; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.3);
      } catch { /* audio blocked until the user interacts */ }
    };
    socket.on('delivery:offer', onOffer);
    socket.on('delivery:updated', refresh);
    socket.on('order:status', refresh);
    return () => { socket.off('delivery:offer', onOffer); socket.off('delivery:updated', refresh); socket.off('order:status', refresh); };
  }, [socket, qc, toast]);
}

/**
 * While the rider is online, follow the device's GPS and report it every
 * ~10 seconds (and on big moves). Returns nothing; errors surface via onError.
 */
export function useLocationReporting(enabled, onError) {
  const last = useRef({ t: 0, lat: null, lng: null });
  const errRef = useRef(onError);
  errRef.current = onError;
  useEffect(() => {
    if (!enabled || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const l = last.current;
        const moved = l.lat == null || Math.abs(l.lat - latitude) + Math.abs(l.lng - longitude) > 0.0003;
        if (Date.now() - l.t < 10_000 && !moved) return;
        last.current = { t: Date.now(), lat: latitude, lng: longitude };
        try { await api.post('/rider/me/location', { latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)) }); } catch { /* next ping retries */ }
      },
      (err) => errRef.current?.(err),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
}
