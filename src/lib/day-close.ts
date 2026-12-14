/** End-of-day cash closing: what the books expect against what is in the drawer. */
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/current-user";
import { istDate, istDayRange, netPaidPaise } from "@/lib/billing";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { MAX_PAISE } from "@/lib/money";

export const dayCloseSchema = z.object({
  date: z.string().refine((day) => istDayRange(day) !== null, "Not a date"),
  /** The figure shown on screen, so money taken meanwhile cannot slip in unseen. */
  expectedCashPaise: z.number().int().min(-MAX_PAISE).max(MAX_PAISE),
  countedCashPaise: z.number().int().min(0).max(MAX_PAISE),
  note: z.string().trim().max(300).optional(),
});

/** `date` column value for an IST day. */
export const dayKey = (day: string) => new Date(`${day}T00:00:00Z`);

export async function closeDay(request: Request, user: CurrentUser, input: z.infer<typeof dayCloseSchema>) {
  const { date, countedCashPaise, note } = input;
  if (date > istDate(new Date())) throw new ApiError(400, "VALIDATION_ERROR", "That day has not happened yet");
  const { start, end } = istDayRange(date)!;

  // The date is unique in the database, so two people cannot both close it.
  return db.$transaction(async (tx) => {
    if (await tx.dayClose.findUnique({ where: { date: dayKey(date) }, select: { id: true } })) {
      throw new ApiError(409, "ALREADY_CLOSED", "That day is already closed");
    }
    const cash = await tx.payment.findMany({
      where: { mode: "CASH", at: { gte: start, lt: end } },
      select: { kind: true, amountPaise: true },
    });
    const expectedCashPaise = netPaidPaise(cash);
    if (expectedCashPaise !== input.expectedCashPaise) {
      throw new ApiError(409, "EXPECTED_CHANGED", "Cash has moved since this page was opened");
    }
    if (countedCashPaise !== expectedCashPaise && !note) {
      throw new ApiError(400, "NOTE_REQUIRED", "Say why the cash does not match");
    }

    const closed = await tx.dayClose.create({
      data: { date: dayKey(date), expectedCashPaise, countedCashPaise, note: note || null, closedById: user.id },
      select: { id: true },
    });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "DAY_CLOSE",
      entity: "DayClose",
      entityId: closed.id,
      meta: { date, expectedCashPaise, countedCashPaise, note: note || null },
    });
    return closed;
  });
}
