import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

const MAX_BODY_CHARS = 1_000_000;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

function errorJson(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json({ error: { code, message, details } }, { status });
}

/** Every failure leaves as `{ error: { code, message } }`. Unexpected ones are logged, not shown. */
export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return errorJson(error.status, error.code, error.message, error.details);
  }
  if (error instanceof ZodError) {
    const message = error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
    return errorJson(400, "VALIDATION_ERROR", message);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return errorJson(409, "CONFLICT", "That record already exists");
    if (error.code === "P2025") return errorJson(404, "NOT_FOUND", "Not found");
  }
  console.error(error);
  return errorJson(500, "INTERNAL", "Something went wrong");
}

export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  // Requiring JSON also stops plain cross-site form posts.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError(400, "VALIDATION_ERROR", "Send the body as application/json");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) throw new ApiError(400, "VALIDATION_ERROR", "Request is too large");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Body is not valid JSON");
  }
  return schema.parse(body);
}
