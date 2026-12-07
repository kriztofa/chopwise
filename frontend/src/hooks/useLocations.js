import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export const useLocations = () =>
  useQuery({ queryKey: ['locations'], queryFn: async () => (await api.get('/locations')).data.data, staleTime: Infinity });
