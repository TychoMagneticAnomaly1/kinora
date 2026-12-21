// Small client for the Spruce Health API (https://developer.sprucehealth.com).
// Spruce is the practice inbox: texts, calls and email all arrive there, and
// it signs the HIPAA agreement for everything it stores.

import crypto from "node:crypto";

const BASE = "https://api.sprucehealth.com/v1";

function authHeader() {
  const { SPRUCE_ACCESS_ID, SPRUCE_SECRET_KEY } = process.env;
  if (!SPRUCE_ACCESS_ID || !SPRUCE_SECRET_KEY) throw new Error("Set SPRUCE_ACCESS_ID and SPRUCE_SECRET_KEY.");
  return "Bearer " + Buffer.from(`${SPRUCE_ACCESS_ID}:${SPRUCE_SECRET_KEY}`).toString("base64");
}

async function call(method, path, body, idempotencyKey) {
  const headers = { Authorization: authHeader(), "Content-Type": "application/json" };
  if (idempotencyKey) headers["s-idempotency-key"] = idempotencyKey.slice(0, 255);
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 422) return null; // duplicate request: Spruce already did this
  if (!res.ok) throw new Error(`Spruce ${method} ${path} failed: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// Checks that a webhook really came from Spruce: HMAC-SHA256 of the raw body,
// compared with the base64 X-Spruce-Signature header.
export function verifySignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const given = Buffer.from(signatureHeader, "base64");
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

// The latest messages in a conversation, oldest first.
export async function recentItems(conversationId, count = 30) {
  const data = await call("GET", `/conversations/${conversationId}/items?pageSize=${count}&order=newest_first`);
  return (data?.conversationItems ?? []).reverse();
}

const textBody = (text) => [{ type: "text", value: text }];

// Sends a message the patient sees, by the same channel they used (text or email).
export function sendMessage(conversationId, text, idempotencyKey) {
  return call("POST", `/conversations/${conversationId}/messages`, { body: textBody(text) }, idempotencyKey);
}

// Posts a note only staff can see. Pass memberIds to page those staff members.
export function postNote(conversationId, text, { pageMemberIds = [], idempotencyKey } = {}) {
  const body = textBody(text);
  for (const id of pageMemberIds) body.push({ type: "page", value: id });
  return call("POST", `/conversations/${conversationId}/messages`, { body, internal: true }, idempotencyKey);
}

export async function listScheduled(conversationId) {
  const data = await call("GET", `/conversations/${conversationId}/scheduledmessages`);
  return data?.scheduledMessages ?? [];
}

export function scheduleMessage(conversationId, text, sendAt, idempotencyKey) {
  return call(
    "POST",
    `/conversations/${conversationId}/scheduledmessages`,
    { message: { body: textBody(text) }, sendAt: sendAt.toISOString() },
    idempotencyKey,
  );
}

export function deleteScheduled(scheduledMessageId) {
  return call("DELETE", `/scheduledmessages/${scheduledMessageId}`);
}
