// Plain rules that don't need AI: follow-up timing, opt-outs, and when to
// step back because a person is already handling the conversation.

import { loadContent } from "./facts.mjs";

const bookingLink = loadContent().links?.firstVisit ?? "";

// Sent 1 day and 3 days after the booking link, unless the patient writes back first.
export const FOLLOWUPS = [
  `Hi, it's Kinora Medical's scheduling assistant. Just checking in: you can pick a time with Dr. Clarke here whenever you're ready: ${bookingLink} If you've already booked, you're all set.`,
  `One last note from Kinora Medical: Dr. Clarke still has openings for a first visit by video or in Columbia. Book here: ${bookingLink} Reply anytime with questions.`,
];

const HOUR = 3600 * 1000;
const STAFF_HOURS = 12; // assistant stays quiet this long after a staff member writes
const HANDOFF_HOURS = 24; // ...and this long after it hands a conversation to a person

export function isOptOut(text = "") {
  return /^\s*(stop|stopall|unsubscribe|cancel|end|quit|opt[\s-]?out)\s*[.!]*\s*$/i.test(text);
}

const recent = (item, hours, now) => item.createdAt && now - new Date(item.createdAt) < hours * HOUR;

// A staff member typed a message to the patient recently. Messages sent through
// the API (by this assistant) carry a requestId; ones typed in the Spruce app don't.
export function staffIsHandling(items, now = new Date()) {
  return items.some(
    (i) =>
      i.direction === "outbound" && !i.isInternalNote && !i.requestId && !FOLLOWUPS.includes(i.text) && recent(i, STAFF_HOURS, now),
  );
}

// The assistant handed this conversation to a person recently.
export function recentHandoff(items, now = new Date()) {
  return items.some(
    (i) => i.isInternalNote && /^(🤖 Needs a person|🚨 URGENT)/u.test(i.text ?? "") && recent(i, HANDOFF_HOURS, now),
  );
}

// Eastern-time offset like "-05:00" for a given moment.
function easternOffset(date) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "longOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName").value; // e.g. "GMT-05:00"
  return name.replace("GMT", "") || "+00:00";
}

// 10:00 AM Eastern, `days` days from now, moved off Sunday (the office is closed).
export function tenAmEastern(now, days) {
  let d = new Date(now.getTime() + days * 24 * HOUR);
  const ymd = (x) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(x); // YYYY-MM-DD
  const weekday = (x) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(x);
  if (weekday(d) === "Sun") d = new Date(d.getTime() + 24 * HOUR);
  return new Date(`${ymd(d)}T10:00:00${easternOffset(d)}`);
}

export function followupTimes(now) {
  return [tenAmEastern(now, 1), tenAmEastern(now, 3)];
}
