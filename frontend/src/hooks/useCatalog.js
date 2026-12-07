import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: async () => (await api.get('/categories')).data.data, staleTime: 5 * 60_000 });

export const useRestaurants = (params = {}) =>
  useQuery({ queryKey: ['restaurants', params], queryFn: async () => (await api.get('/restaurants', { params })).data.data });
