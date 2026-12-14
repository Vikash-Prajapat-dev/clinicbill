"use client";

import { useLocale, useTranslations } from "next-intl";

export type ApiFailure = { code: string; message: string; details?: unknown };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiFailure };

type Method = "GET" | "POST" | "PATCH";

export async function callApi<T>(url: string, method: Method, body?: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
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
  const locale = useLocale();
  return (error: ApiFailure) => {
    const text = t.has(error.code) ? t(error.code) : error.message;
    // The field detail comes from the server in English, so it is shown only to English readers.
    return error.code === "VALIDATION_ERROR" && locale === "en" ? `${text} (${error.message})` : text;
  };
}
