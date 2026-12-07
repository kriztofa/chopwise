import { useCallback, useState } from 'react';

/** Minimal form state: values, server field errors, a top-level error and a submit wrapper. */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const set = useCallback((name, value) => {
    setValues((v) => {
      const next = structuredClone(v);
      const keys = name.split('.');
      let o = next;
      keys.slice(0, -1).forEach((k) => { o = o[k]; });
      o[keys.at(-1)] = value;
      return next;
    });
    setFieldErrors((f) => (f[name] ? { ...f, [name]: undefined } : f));
  }, []);

  const bind = (name) => ({
    name,
    value: name.split('.').reduce((o, k) => o?.[k], values) ?? '',
    onChange: (e) => set(name, e.target.value),
    error: fieldErrors[name],
  });

  const submit = (fn) => async (e) => {
    e?.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      await fn(values);
    } catch (err) {
      setFieldErrors(err.fieldErrors ?? {});
      setError(Object.keys(err.fieldErrors ?? {}).length ? 'Please fix the highlighted fields.' : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return { values, set, bind, submit, submitting, error, fieldErrors, setValues, setError };
}
