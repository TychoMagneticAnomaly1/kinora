// The assistant's web server. Spruce calls POST /spruce-webhook every time a
// message arrives in the practice inbox. For each new patient message we ask
// Claude what to do (brain.mjs), then act on it in Spruce (spruce.mjs).
//
// Settings come from environment variables (see README.md):
//   ASSISTANT_MODE           "test" (default): post suggested replies as staff-only notes.
//                            "live": send replies to patients.
//   SPRUCE_ACCESS_ID, SPRUCE_SECRET_KEY, SPRUCE_WEBHOOK_SECRET
//   SPRUCE_PAGE_MEMBER_IDS   comma-separated Spruce member IDs to page on handoffs
//   ANTHROPIC_API_KEY
//
// Privacy: this server keeps no patient data. It never writes message text to logs.

import http from "node:http";
import { decide } from "./brain.mjs";
import { loadFacts } from "./facts.mjs";
import * as spruce from "./spruce.mjs";
import { FOLLOWUPS, followupTimes, isOptOut, staffIsHandling, recentHandoff } from "./rules.mjs";

const MODE = process.env.ASSISTANT_MODE === "live" ? "live" : "test";
const PAGE_IDS = (process.env.SPRUCE_PAGE_MEMBER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const log = (event, fields = {}) => console.log(JSON.stringify({ event, mode: MODE, ...fields }));

// Builds the function that handles one new message. The pieces are passed in
// so the tests can swap Spruce and Claude for fakes.
export function createHandler({ mode = MODE, pageIds = PAGE_IDS, facts = loadFacts(), api = spruce, decideFn = decide } = {}) {
  const seen = new Set(); // message IDs already handled (Spruce can deliver a webhook twice)

  async function cancelFollowups(conversationId) {
    const pending = await api.listScheduled(conversationId);
    for (const s of pending) {
      const text = s.message?.body?.find((b) => b.type === "text")?.value;
      if (!s.sentConversationItemId && FOLLOWUPS.includes(text)) await api.deleteScheduled(s.id);
    }
  }

  async function scheduleFollowups(conversationId, itemId) {
    const times = followupTimes(new Date());
    for (let i = 0; i < FOLLOWUPS.length; i++) {
      await api.scheduleMessage(conversationId, FOLLOWUPS[i], times[i], `${itemId}-followup-${i}`);
    }
  }

  return async function handleItem(item) {
    if (item.direction !== "inbound" || item.isInternalNote || seen.has(item.id)) return;
    seen.add(item.id);
    if (seen.size > 5000) seen.delete(seen.values().next().value);
    const convo = item.conversationId;

    // Any new message from the patient replaces the old reminder plan.
    await cancelFollowups(convo);
    if (isOptOut(item.text)) return log("opt_out", { item: item.id });

    const items = await api.recentItems(convo);
    const decision = await decideFn(facts, items);
    log("decision", { item: item.id, action: decision.action, urgent: decision.urgent });

    const page = decision.urgent || decision.action === "handoff" ? pageIds : [];
    const key = (suffix) => `${item.id}-${suffix}`;

    // A person is already handling this conversation: only speak up if it's urgent.
    if (!decision.urgent && (staffIsHandling(items) || recentHandoff(items))) {
      return log("staff_handling", { item: item.id });
    }

    if (mode === "test") {
      const label = decision.urgent ? "URGENT, needs a person now" : decision.action === "handoff" ? "Needs a person" : null;
      const lines = ["🤖 Assistant (test mode, nothing was sent to the patient)"];
      if (label) lines.push(`${label}: ${decision.handoff_reason}`);
      if (decision.action === "no_reply") lines.push("Suggested: no reply needed.");
      else lines.push(`Suggested reply: ${decision.message}`);
      if (decision.schedule_followups) lines.push("Would also schedule follow-ups in 1 and 3 days if they don't write back.");
      await api.postNote(convo, lines.join("\n"), { pageMemberIds: page, idempotencyKey: key("note") });
      return;
    }

    if (decision.action === "no_reply") return;
    await api.sendMessage(convo, decision.message, key("reply"));
    if (decision.action === "handoff") {
      const label = decision.urgent ? "🚨 URGENT, needs a person now" : "🤖 Needs a person";
      await api.postNote(convo, `${label}: ${decision.handoff_reason}`, { pageMemberIds: page, idempotencyKey: key("note") });
    } else if (decision.schedule_followups) {
      await scheduleFollowups(convo, item.id);
    }
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

let handler; // created when the server starts

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200).end(`Kinora assistant is running (${MODE} mode).`);
    return;
  }
  if (req.method !== "POST" || req.url !== "/spruce-webhook") {
    res.writeHead(404).end();
    return;
  }
  const raw = await readBody(req);
  if (!spruce.verifySignature(raw, req.headers["x-spruce-signature"], process.env.SPRUCE_WEBHOOK_SECRET)) {
    log("bad_signature");
    res.writeHead(401).end();
    return;
  }
  // Spruce wants an answer within 5 seconds, and Claude can take longer,
  // so we say "got it" first and do the work right after.
  res.writeHead(200).end();
  let event;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return log("bad_json");
  }
  if (event.type !== "conversationItem.created" || !event.data?.object) return;
  handler(event.data.object).catch((err) => log("error", { item: event.data.object.id, error: String(err.message).slice(0, 300) }));
});

// Start the server only when run directly (`npm start`), not when tests import this file.
if (import.meta.url === `file://${process.argv[1]}`) {
  handler = createHandler();
  const port = Number(process.env.PORT) || 8080;
  server.listen(port, () => log("started", { port }));
}
