import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { getAccessToken, refreshSession } from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const SocketContext = createContext(null);

/**
 * One authenticated Socket.IO connection per signed-in user. Pushes
 * notifications into the UI and keeps related queries fresh.
 */
export function SocketProvider({ children }) {
  const { user, status } = useAuth();
  const [socket, setSocket] = useState(null);
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (status !== 'authenticated') return undefined;
    const s = io(import.meta.env.VITE_API_URL || undefined, {
      auth: (cb) => cb({ token: getAccessToken() }), // read fresh token on every (re)connect
      transports: ['websocket', 'polling'],
    });
    s.on('connect_error', async (err) => {
      if (err.message === 'TOKEN_EXPIRED' || err.message === 'UNAUTHORIZED') {
        try { await refreshSession(); s.connect(); } catch { /* signed out */ }
      }
    });
    s.on('notification', (n) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      if (n.data?.orderId) {
        qc.invalidateQueries({ queryKey: ['orders'] });
        qc.invalidateQueries({ queryKey: ['order', n.data.orderId] });
      }
      toast({ title: n.title, message: n.body });
    });
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); };
  }, [status, user?.id, qc, toast]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);
