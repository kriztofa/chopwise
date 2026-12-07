import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: async () => (await api.get('/categories')).data.data, staleTime: 5 * 60_000 });

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false));

export const useRestaurants = (params = {}) =>
  useQuery({
    queryKey: ['restaurants', clean(params)],
    queryFn: async () => (await api.get('/restaurants', { params: clean(params) })).data,
    placeholderData: keepPreviousData,
  });

export const useSearch = (params) =>
  useQuery({
    queryKey: ['search', clean(params)],
    queryFn: async () => (await api.get('/search', { params: clean(params) })).data.data,
    enabled: !!params.q || !!params.category,
    placeholderData: keepPreviousData,
  });
