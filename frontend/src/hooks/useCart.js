import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

/** Server-side cart for signed-in customers. Every mutation returns the new cart. */
export function useCart() {
  const { user, status } = useAuth();
  const enabled = status === 'authenticated' && user?.role === 'CUSTOMER';
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['cart'], queryFn: async () => (await api.get('/cart')).data.data, enabled });
  const put = (r) => qc.setQueryData(['cart'], r.data.data);

  const add = useMutation({ mutationFn: (body) => api.post('/cart/items', body), onSuccess: put });
  const update = useMutation({ mutationFn: ({ itemId, ...body }) => api.patch(`/cart/items/${itemId}`, body), onSuccess: put });
  const remove = useMutation({ mutationFn: (itemId) => api.delete(`/cart/items/${itemId}`), onSuccess: put });
  const clear = useMutation({ mutationFn: () => api.delete('/cart'), onSuccess: put });

  return { cart: query.data, query, enabled, add, update, remove, clear };
}
