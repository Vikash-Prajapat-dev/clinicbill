/** Pure IPD rules: days charged, running-bill lines and settling advances. No database here. */
import { balancePaise, istDate, MAX_QTY, netPaidPaise } from "./billing";

export const ROOM_CATEGORY = "Room and nursing";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * One day for each midnight (IST) between admission and discharge, and at least one.
 * Admitted on the 10th and discharged on the 12th is two days.
 */
export function stayDays(admittedAt: Date, until: Date): number {
  const midnights = (Date.parse(istDate(until)) - Date.parse(istDate(admittedAt))) / DAY_MS;
  return Math.max(1, midnights);
}

/** The daily rates agreed at admission, so a later rate change does not reprice the stay. */
export type StayTerms = {
  roomServiceId: string | null;
  wardType: string;
  wardTypeHi: string | null;
  roomRatePaise: number;
  nursingServiceId: string | null;
  nursingName: string | null;
  nursingNameHi: string | null;
  nursingRatePaise: number | null;
};

export type StayLine = {
  serviceId: string | null;
  name: string;
  nameHi: string | null;
  category: string;
  ratePaise: number;
  qty: number;
};

/** What the stay costs so far: the daily charges, then everything added during the stay. */
export function stayLines(terms: StayTerms, charges: readonly StayLine[], days: number): StayLine[] {
  const daily: StayLine[] = [
    {
      serviceId: terms.roomServiceId,
      name: terms.wardType,
      nameHi: terms.wardTypeHi,
      category: ROOM_CATEGORY,
      ratePaise: terms.roomRatePaise,
      qty: days,
    },
  ];
  if (terms.nursingName !== null && terms.nursingRatePaise !== null) {
    daily.push({
      serviceId: terms.nursingServiceId,
      name: terms.nursingName,
      nameHi: terms.nursingNameHi,
      category: ROOM_CATEGORY,
      ratePaise: terms.nursingRatePaise,
      qty: days,
    });
  }

  const added: StayLine[] = [];
  for (const { serviceId, name, nameHi, category, ratePaise, qty } of charges) {
    const same = added.find(
      (line) =>
        line.serviceId === serviceId && line.name === name && line.ratePaise === ratePaise && line.qty + qty <= MAX_QTY,
    );
    if (same) same.qty += qty;
    else added.push({ serviceId, name, nameHi, category, ratePaise, qty });
  }
  return [...daily, ...added];
}

/** Where a stay or a bill stands: money kept, still owed, or to be given back. */
export function settle(totalPaise: number, payments: Parameters<typeof netPaidPaise>[0]) {
  const balance = balancePaise(totalPaise, payments);
  return { paidPaise: netPaidPaise(payments), duePaise: Math.max(balance, 0), refundPaise: Math.max(-balance, 0) };
}
