import { CardSchedule, DayStats } from "./types";

/** Local calendar day of `ts`, as `YYYY-MM-DD`. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Local midnight at the start of the day `ts` falls in. */
export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Midnight `n` local days after the day `ts` falls in (DST-safe). */
function addDays(ts: number, n: number): number {
  const d = new Date(startOfDay(ts));
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export interface StatsCard {
  schedule: CardSchedule | undefined;
}

export interface DayPoint {
  day: string;
  reviews: number;
  /** Share of previously seen cards remembered that day, or null with none. */
  retention: number | null;
}

export interface Stats {
  total: number;
  /** Never-reviewed cards. */
  fresh: number;
  suspended: number;
  /** Reviewed cards due by the end of today (including overdue ones). */
  dueToday: number;
  reviewedToday: number;
  /** Consecutive days with at least one review, ending today or yesterday. */
  streak: number;
  /** Retention over the last 30 days, or null with no reviews of seen cards. */
  retention30: number | null;
  /** The last 30 days, oldest first. */
  daily: DayPoint[];
  /** Reviewed cards coming due on each of the next 7 days (index 0 = tomorrow). */
  forecast: number[];
}

function retention(days: DayStats[]): number | null {
  let passed = 0;
  let failed = 0;
  for (const d of days) {
    passed += d.passed;
    failed += d.failed;
  }
  return passed + failed ? passed / (passed + failed) : null;
}

/** Count consecutive days with reviews, ending today, or yesterday if none today yet. */
export function streak(history: Record<string, DayStats>, now: number): number {
  const reviewed = (ts: number) => (history[dayKey(ts)]?.reviews ?? 0) > 0;
  let day = startOfDay(now);
  if (!reviewed(day)) day = addDays(day, -1);
  let count = 0;
  while (reviewed(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

export function computeStats(
  cards: StatsCard[],
  history: Record<string, DayStats>,
  now = Date.now(),
): Stats {
  const endOfToday = addDays(now, 1);
  const forecastEdges = Array.from({ length: 8 }, (_, i) => addDays(now, i + 1));
  const forecast = new Array<number>(7).fill(0);

  let fresh = 0;
  let suspended = 0;
  let dueToday = 0;
  for (const { schedule: s } of cards) {
    if (!s || (s.reps === 0 && s.lastReviewed === null)) {
      if (s?.suspended) suspended += 1;
      else fresh += 1;
      continue;
    }
    if (s.suspended) {
      suspended += 1;
      continue;
    }
    if (s.due < endOfToday) {
      dueToday += 1;
      continue;
    }
    for (let i = 0; i < 7; i++) {
      if (s.due >= forecastEdges[i] && s.due < forecastEdges[i + 1]) {
        forecast[i] += 1;
        break;
      }
    }
  }

  const daily: DayPoint[] = [];
  const last30: DayStats[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = dayKey(addDays(now, -i));
    const h = history[day];
    if (h) last30.push(h);
    daily.push({
      day,
      reviews: h?.reviews ?? 0,
      retention: h ? retention([h]) : null,
    });
  }

  return {
    total: cards.length,
    fresh,
    suspended,
    dueToday,
    reviewedToday: history[dayKey(now)]?.reviews ?? 0,
    streak: streak(history, now),
    retention30: retention(last30),
    daily,
    forecast,
  };
}

