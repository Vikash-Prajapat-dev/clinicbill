"use client";

import { useTranslations } from "next-intl";

export type ApiFailure = { code: string; message: string; details?: unknown };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiFailure };

export async function callApi<T>(url: string, method: "POST" | "PATCH", body: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    return response.ok ? { ok: true, data } : { ok: false, error: data.error };
  } catch {
    return { ok: false, error: { code: "NETWORK", message: "Cannot reach the server" } };
  }
}

/** Translated text for a failure, with the field detail for validation errors. */
export function useErrorText() {
  const t = useTranslations("errors");
  return (error: ApiFailure) => {
    const text = t.has(error.code) ? t(error.code) : error.message;
    return error.code === "VALIDATION_ERROR" ? `${text} (${error.message})` : text;
  };
}
