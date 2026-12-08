import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Bike, ClipboardList, CreditCard, FileClock, LayoutDashboard, MessageSquareWarning, Percent, Settings2, Store, Tags, Users } from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { api } from '../../lib/api';
import { useSocket } from '../../context/SocketContext';

export const useAdminStats = () => useQuery({ queryKey: ['admin', 'stats'], queryFn: async () => (await api.get('/admin/stats')).data.data, refetchInterval: 30_000 });

export default function AdminLayout() {
  const stats = useAdminStats();
  const socket = useSocket();
  const qc = useQueryClient();
  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
    socket.on('order:status', refresh);
    socket.on('complaint:new', refresh);
    return () => { socket.off('order:status', refresh); socket.off('complaint:new', refresh); };
  }, [socket, qc]);
  const p = stats.data?.pending ?? {};
  return (
    <DashboardLayout
      subtitle="Admin"
      title="Chopwise HQ"
      nav={[
        { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
        { to: '/admin/restaurants', label: 'Restaurants', icon: Store, badge: p.restaurants },
        { to: '/admin/riders', label: 'Riders', icon: Bike, badge: p.riders },
        { to: '/admin/users', label: 'Users', icon: Users },
        { to: '/admin/categories', label: 'Categories', icon: Tags },
        { to: '/admin/promotions', label: 'Promotions', icon: Percent },
        { to: '/admin/fees', label: 'Fees', icon: Settings2 },
        { to: '/admin/payments', label: 'Payments', icon: CreditCard, badge: p.failedRefunds },
        { to: '/admin/reports', label: 'Revenue', icon: BarChart3 },
        { to: '/admin/complaints', label: 'Complaints', icon: MessageSquareWarning, badge: p.complaints },
        { to: '/admin/activity', label: 'Activity log', icon: FileClock },
      ]}
    />
  );
}
