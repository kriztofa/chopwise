import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

export function useReorder() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  return useMutation({
    mutationFn: async (orderId) => (await api.post(`/orders/${orderId}/reorder`)).data.data,
    onSuccess: ({ cart, skipped, priceChanged }) => {
      qc.setQueryData(['cart'], cart);
      const notes = [skipped.length && `${skipped.join(', ')} ${skipped.length > 1 ? 'are' : 'is'} unavailable`, priceChanged.length && 'some prices have changed'].filter(Boolean);
      toast({ tone: notes.length ? 'info' : 'success', title: 'Items added to your cart', message: notes.length ? `Heads up: ${notes.join('; ')}.` : undefined });
      navigate('/cart');
    },
    onError: (e) => toast({ tone: 'error', title: 'Couldn’t reorder', message: e.message }),
  });
}
