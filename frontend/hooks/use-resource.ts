"use client";
import { useEffect, useState } from "react";
import { api, message } from "@/services/api";

export function useResource<T>(path: string | null, revision = 0) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key: "" });
  const key = path ? path + ":" + revision : "";
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState({ key, data }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ key, error: message(error) }); });
    return () => controller.abort();
  }, [path, key]);
  return { data: key && state.key === key ? state.data : undefined,
    error: key && state.key === key ? state.error : undefined, loading: Boolean(key && state.key !== key) };
}

export function useDebounce(value: string) {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(value), 300);
    return () => window.clearTimeout(timer);
  }, [value]);
  return current;
}
