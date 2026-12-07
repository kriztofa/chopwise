import axios from 'axios';

// All requests go to /api/v1. In dev, Vite proxies to the Express API;
// in production set VITE_API_URL to the API origin.
export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api/v1`,
  withCredentials: true,
  timeout: 15000,
});

// Normalise every failure into { status, code, message, details }.
export function toApiError(err) {
  if (err?.response?.data?.error) return { status: err.response.status, ...err.response.data.error };
  if (err?.code === 'ECONNABORTED') return { status: 0, code: 'TIMEOUT', message: 'The request timed out. Check your connection.' };
  if (err?.request) return { status: 0, code: 'NETWORK', message: 'Can’t reach Chopwise right now. Check your connection and try again.' };
  return { status: 0, code: 'UNKNOWN', message: err?.message || 'Something went wrong.' };
}

api.interceptors.response.use((r) => r, (err) => Promise.reject(toApiError(err)));
