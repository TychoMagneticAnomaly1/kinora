// Run with `npm test`. These tests use fake Spruce and fake Claude, so they
// need no accounts, no API keys and no patient data.

import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { buildFacts, loadContent } from "../facts.mjs";
import { formatConversation, systemPrompt } from "../brain.mjs";
import { verifySignature } from "../spruce.mjs";
import { FOLLOWUPS, isOptOut, staffIsHandling, recentHandoff, tenAmEastern } from "../rules.mjs";
import { createHandler } from "../server.mjs";

const now = new Date();
const ago = (hours) => new Date(now - hours * 3600e3).toISOString();

test("facts leave out [bracketed] placeholders", () => {
  const facts = buildFacts(loadContent());
  assert.ok(facts.includes("zocdoc.com"), "booking link is included");
  assert.ok(!/\[[^\]]*\]/.test(facts), "no placeholder text reaches the assistant");
});

test("system prompt carries the facts and the safety rules", () => {
  const prompt = systemPrompt("- Phone: 555");
  assert.ok(prompt.includes("- Phone: 555"));
  assert.ok(prompt.includes("911"));
  assert.ok(prompt.includes("Do not give any medical information"));
});

test("conversation is labelled by who wrote each line", () => {
  const text = formatConversation([
    { direction: "inbound", text: "Hi", createdAt: ago(1) },
    { direction: "outbound", text: "Hello!", createdAt: ago(0.5) },
    { direction: "none", isInternalNote: true, text: "note", createdAt: ago(0.2) },
  ]);
  assert.match(text, /Patient: Hi/);
  assert.match(text, /Kinora: Hello!/);
  assert.match(text, /Staff note \(patient can't see\): note/);
});

test("webhook signature check", () => {
  const body = Buffer.from('{"type":"x"}');
  const sig = crypto.createHmac("sha256", "secret").update(body).digest("base64");
  assert.equal(verifySignature(body, sig, "secret"), true);
  assert.equal(verifySignature(body, sig, "wrong"), false);
  assert.equal(verifySignature(body, undefined, "secret"), false);
});

test("opt-out words", () => {
  for (const t of ["STOP", "stop.", " Unsubscribe ", "opt out"]) assert.ok(isOptOut(t), t);
  for (const t of ["can I stop by tomorrow?", "Hi"]) assert.ok(!isOptOut(t), t);
});

test("steps back when staff typed recently, not for its own messages", () => {
  assert.ok(staffIsHandling([{ direction: "outbound", text: "Hi, this is Amy", createdAt: ago(2) }], now));
  assert.ok(!staffIsHandling([{ direction: "outbound", text: "Hi", requestId: "r1", createdAt: ago(2) }], now));
  assert.ok(!staffIsHandling([{ direction: "outbound", text: "Hi, this is Amy", createdAt: ago(20) }], now));
  assert.ok(recentHandoff([{ isInternalNote: true, text: "🤖 Needs a person: billing", createdAt: ago(3) }], now));
  assert.ok(!recentHandoff([{ isInternalNote: true, text: "🤖 Assistant (test mode...", createdAt: ago(3) }], now));
});

test("follow-ups go out at 10 AM Eastern and never on Sunday", () => {
  const saturdayNoon = new Date("2027-01-02T17:00:00Z"); // Sat 12:00 PM Eastern
  const t = tenAmEastern(saturdayNoon, 1);
  assert.equal(t.toISOString(), "2027-01-04T15:00:00.000Z"); // Mon 10:00 AM EST
  const summer = tenAmEastern(new Date("2027-07-06T16:00:00Z"), 1);
  assert.equal(summer.toISOString(), "2027-07-07T14:00:00.000Z"); // 10:00 AM EDT
});

// A fake Spruce that records what the assistant did.
function fakeSpruce(items = [], scheduled = []) {
  const calls = [];
  return {
    calls,
    listScheduled: async () => scheduled,
    deleteScheduled: async (id) => calls.push(["delete", id]),
    recentItems: async () => items,
    sendMessage: async (c, text) => calls.push(["send", text]),
    postNote: async (c, text, opts) => calls.push(["note", text, opts.pageMemberIds]),
    scheduleMessage: async (c, text, at) => calls.push(["schedule", at.toISOString()]),
  };
}
const inbound = (id, text = "How do I book?") => ({ id, conversationId: "c1", direction: "inbound", text, createdAt: now.toISOString() });
const decision = (fields) => async () => ({ action: "reply", urgent: false, message: "Book here", handoff_reason: "", schedule_followups: false, ...fields });

test("test mode only posts a staff note", async () => {
  const api = fakeSpruce([inbound("i1")]);
  const handle = createHandler({ mode: "test", facts: "", api, decideFn: decision({ schedule_followups: true }) });
  await handle(inbound("i1"));
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0][0], "note");
  assert.match(api.calls[0][1], /Suggested reply: Book here/);
});

test("live mode replies and schedules two follow-ups", async () => {
  const api = fakeSpruce([inbound("i2")]);
  const handle = createHandler({ mode: "live", facts: "", api, decideFn: decision({ schedule_followups: true }) });
  await handle(inbound("i2"));
  assert.deepEqual(api.calls.map((c) => c[0]), ["send", "schedule", "schedule"]);
});

test("live handoff sends a holding reply and pages staff", async () => {
  const api = fakeSpruce([inbound("i3")]);
  const handle = createHandler({
    mode: "live", pageIds: ["m1"], facts: "", api,
    decideFn: decision({ action: "handoff", urgent: true, message: "Call 911 now.", handoff_reason: "possible emergency" }),
  });
  await handle(inbound("i3"));
  assert.deepEqual(api.calls[0], ["send", "Call 911 now."]);
  assert.equal(api.calls[1][0], "note");
  assert.match(api.calls[1][1], /URGENT/);
  assert.deepEqual(api.calls[1][2], ["m1"]);
});

test("ignores its own messages, duplicates and opt-outs, and cancels pending follow-ups", async () => {
  const api = fakeSpruce([], [{ id: "s1", message: { body: [{ type: "text", value: FOLLOWUPS[0] }] } }, { id: "s2", message: { body: [{ type: "text", value: "staff reminder" }] } }]);
  let asked = 0;
  const handle = createHandler({ mode: "live", facts: "", api, decideFn: async () => (asked++, decision({})()) });
  await handle({ ...inbound("o1"), direction: "outbound" });
  await handle(inbound("s", "STOP"));
  assert.equal(asked, 0);
  assert.deepEqual(api.calls, [["delete", "s1"]], "only the assistant's own follow-up is cancelled");
  await handle(inbound("d1"));
  await handle(inbound("d1"));
  assert.equal(asked, 1);
});

test("stays quiet when staff is handling, unless urgent", async () => {
  const staffMsg = { direction: "outbound", text: "Hi, it's Amy", createdAt: ago(1) };
  const api = fakeSpruce([staffMsg, inbound("q1")]);
  await createHandler({ mode: "live", facts: "", api, decideFn: decision({}) })(inbound("q1"));
  assert.equal(api.calls.length, 0);
  await createHandler({ mode: "live", facts: "", api, decideFn: decision({ action: "handoff", urgent: true, message: "Call 911." }) })(inbound("q2"));
  assert.equal(api.calls[0][0], "send");
});
