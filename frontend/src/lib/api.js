import axios from 'axios';

const baseURL = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

// All requests go to /api/v1. In dev, Vite proxies to the Express API;
// in production set VITE_API_URL to the API origin.
export const api = axios.create({ baseURL, withCredentials: true, timeout: 15000 });

// ---------- Access token (memory only; never localStorage) ----------
let accessToken = null;
export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;

// ---------- Session refresh (deduplicated) ----------
// The refresh token lives in an httpOnly cookie. Concurrent callers share one
// request, because the server rotates the token on every refresh.
let refreshing = null;
const sessionListeners = new Set();
export const onSessionChange = (fn) => { sessionListeners.add(fn); return () => sessionListeners.delete(fn); };

export function refreshSession() {
  if (!refreshing) {
    refreshing = axios
      .post(`${baseURL}/auth/refresh`, null, { withCredentials: true, timeout: 15000 })
      .then((r) => { setAccessToken(r.data.data.accessToken); sessionListeners.forEach((fn) => fn(r.data.data.user)); return r.data.data; })
      .catch((e) => { setAccessToken(null); sessionListeners.forEach((fn) => fn(null)); throw toApiError(e); })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

// Normalise every failure into { status, code, message, details, fieldErrors }.
export function toApiError(err) {
  if (err?.isApiError) return err;
  let e;
  if (err?.response?.data?.error) e = { status: err.response.status, ...err.response.data.error };
  else if (err?.code === 'ECONNABORTED') e = { status: 0, code: 'TIMEOUT', message: 'The request timed out. Check your connection.' };
  else if (err?.request) e = { status: 0, code: 'NETWORK', message: 'Can’t reach Chopwise right now. Check your connection and try again.' };
  else e = { status: 0, code: 'UNKNOWN', message: err?.message || 'Something went wrong.' };
  // "body.restaurant.name" -> { "restaurant.name": "..." } for forms
  e.fieldErrors = Object.fromEntries((e.details ?? []).map((d) => [d.field.replace(/^(body|query|params)\./, ''), d.message]));
  e.isApiError = true;
  return e;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const original = err.config;
    const isAuthCall = original?.url?.startsWith('/auth/');
    if (err.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true;
      try {
        await refreshSession();
        return api(original);
      } catch { /* fall through to the original error */ }
    }
    return Promise.reject(toApiError(err));
  },
);
