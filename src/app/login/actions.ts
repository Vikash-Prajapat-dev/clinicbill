"use server";

import { CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";

/** Public: signing in. Returns an error code, or redirects on success. */
export async function loginAction(_previous: string | null, form: FormData): Promise<string | null> {
  try {
    await signIn("credentials", {
      phone: form.get("phone"),
      password: form.get("password"),
      redirectTo: "/dashboard",
    });
    return null;
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      return error.code === "rate_limited" ? "RATE_LIMITED" : "INVALID_LOGIN";
    }
    throw error; // includes the success redirect
  }
}
