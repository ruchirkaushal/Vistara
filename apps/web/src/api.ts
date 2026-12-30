import { useEffect, useState } from "react";

export class ApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch("/api" + url, {
    method,
    headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(data?.error?.message || "The server is not answering. Please try again.", data?.error?.code || "network");
  return data as T;
}

export function useApi<T>(url: string | null) {
  const [state, set] = useState<{ url: string | null; data?: T; error?: string }>({ url: null });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!url) return;
    let live = true;
    api<T>(url).then(
      (data) => live && set({ url, data }),
      (e) => live && set({ url, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [url, turn]);
  const fresh = state.url === url;
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, reload: () => setTurn((n) => n + 1) };
}
