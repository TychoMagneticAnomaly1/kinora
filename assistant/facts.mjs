// Turns the website's content.json into a plain "facts sheet" for the assistant.
// The assistant may only tell patients things that appear here, so the website
// and the assistant always say the same prices, hours and links.
//
// Text in [square brackets] is a placeholder on the website. Those values are
// left out here, so the assistant never quotes a made-up price or number.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// Deployed copies carry their own content.json (see "npm run sync-facts").
// When running from the repository, fall back to the website's copy.
export function loadContent() {
  for (const file of [path.join(here, "content.json"), path.join(here, "..", "content.json")]) {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  }
  throw new Error("content.json not found. Run `npm run sync-facts` first.");
}

const isPlaceholder = (value) => typeof value !== "string" || /\[[^\]]*\]/.test(value);
const known = (value) => (isPlaceholder(value) ? null : value);

export function buildFacts(content, extraFacts = "") {
  const p = content.practice ?? {};
  const price = content.pricing ?? {};
  const links = content.links ?? {};
  const lines = [];
  const add = (label, value) => {
    if (known(value)) lines.push(`- ${label}: ${value}`);
  };

  lines.push("## Practice");
  add("Name", p.name);
  add("Doctor", p.doctor);
  add("Phone", p.phone);
  add("Email", p.email);
  add("Office address (the only in-person location)", p.address);
  add("Weekday hours", p.hoursWeekday);
  add("Saturday hours", p.hoursSaturday);
  lines.push("- Care model: direct primary care membership. Telehealth (secure video) anywhere in South Carolina; in-person visits only at the Columbia office.");

  lines.push("", "## Links to send");
  add("Book a first visit or any visit (Zocdoc booking link)", links.firstVisit);
  add("Become a member, individual", links.joinIndividual);
  add("Become a member, family", links.joinFamily);

  lines.push("", "## Prices");
  const priceLines = [
    ["First visit", price.firstVisit],
    ["Regular visit without membership", price.regularVisit],
    ["Individual membership, first month", price.individualFirstMonth],
    ["Individual membership, monthly after that", price.individualMonthly],
    ["Family membership, first month", price.familyFirstMonth],
    ["Family membership, monthly after that", price.familyMonthly],
  ].filter(([, v]) => known(v));
  if (priceLines.length) priceLines.forEach(([k, v]) => add(k, v));
  else lines.push("- No prices are confirmed yet. Say the team will confirm pricing.");

  const cities = (content.cities ?? []).map((c) => known(c.nearby) ?? c.name).filter(Boolean);
  if (cities.length) {
    lines.push("", "## Areas we serve (by telehealth, all of South Carolina)");
    lines.push(`- Including ${cities.join("; ")}`);
  }

  const faq = (content.faq ?? []).filter((f) => known(f.q) && known(f.a));
  if (faq.length) {
    lines.push("", "## Common questions");
    for (const f of faq) lines.push(`- Q: ${f.q}`, `  A: ${f.a}`);
  }

  if (extraFacts.trim()) lines.push("", "## Extra facts from the practice", extraFacts.trim());
  return lines.join("\n");
}

export function loadFacts() {
  const extraFile = path.join(here, "extra-facts.md");
  const raw = fs.existsSync(extraFile) ? fs.readFileSync(extraFile, "utf8") : "";
  const extra = raw.replace(/<!--[\s\S]*?-->/g, ""); // notes to editors are not sent
  return buildFacts(loadContent(), extra);
}
