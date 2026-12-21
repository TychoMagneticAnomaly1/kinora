# Kinora booking assistant

An AI assistant that answers patients who text or email Kinora Medical. It answers questions about the
practice, sends Dr. Clarke's Zocdoc booking link, follows up after 1 and 3 days if they haven't written
back, and hands anything medical, urgent or unusual to a person.

It starts in **test mode**: it writes its suggested reply as a staff-only note in Spruce and sends nothing
to patients. Switch to live mode once you trust its answers.

## How it works

1. A patient texts or emails the practice number or address in **Spruce Health** (the practice inbox).
2. Spruce tells this assistant about the new message (a "webhook").
3. The assistant reads the recent conversation and asks **Claude** what to do. Claude only uses the
   facts from the website's `content.json` plus `extra-facts.md`.
4. The assistant replies in Spruce, or, in test mode, posts its suggestion as a note.
5. Zocdoc handles the actual booking, calendar and reminders. Bookings through the booking link have
   no Zocdoc fee.

The assistant stays quiet in a conversation for 12 hours after a staff member types in it, and for
24 hours after it hands one off, unless the patient's new message is urgent.

| File | What it does |
| --- | --- |
| `server.mjs` | Receives Spruce's webhooks and carries out each decision |
| `brain.mjs` | The instructions Claude follows, and the call to Claude |
| `rules.mjs` | Follow-up wording and timing, opt-outs, when to step back |
| `facts.mjs` | Turns `content.json` into the facts sheet (placeholders in `[brackets]` are left out) |
| `extra-facts.md` | Facts that aren't on the website. Add answers here when the assistant hands off a common question |
| `spruce.mjs` | Talks to the Spruce API |
| `try.mjs` | Runs the brain on made-up conversations |
| `test/` | Automatic checks (`npm test`), no accounts needed |

## What it costs each month

| Service | Cost |
| --- | --- |
| Spruce Health Communicator plan, 1 user | $49 |
| Claude API (Claude Opus 5.5) | About 1 to 3 cents per patient message |
| Google Cloud Run | Likely $0 to $5 at this volume |

## One-time setup

Every service that sees patient messages must sign a HIPAA agreement (a BAA). Don't send real patient
messages through any piece until its agreement is in place.

### 1. Spruce Health

1. Sign up for the **Communicator** plan at sprucehealth.com and get a practice phone number. The HIPAA
   agreement is part of Spruce's terms. Spruce registers the number with phone carriers for business
   texting; that can take a week or two.
2. In Spruce, create an API access ID and secret key (Communicator includes API access). If you can't find
   it, ask Spruce support to "enable the public API".
3. Find the member IDs of the people who should be paged for handoffs (for example Dr. Clarke):

       curl -H "Authorization: Bearer $(printf '%s' "ACCESS_ID:SECRET_KEY" | base64)" \
         https://api.sprucehealth.com/v1/organization/members

### 2. Anthropic (Claude)

1. Create an account at console.anthropic.com and an API key.
2. Sign Anthropic's HIPAA agreement, then contact Anthropic's sales team to turn on use with health
   information for your organization. See
   https://support.claude.com/en/articles/8114513-business-associate-agreements-baa-for-commercial-customers

### 3. Google Cloud

1. Create a Google Cloud project and turn on billing.
2. Accept Google Cloud's HIPAA agreement (Business Associate Amendment) for the account. Google explains
   where at https://cloud.google.com/security/compliance/hipaa
3. Install the `gcloud` command-line tool and run `gcloud auth login`.

### 4. Put the assistant online

From this `assistant` folder:

    npm install
    npm run sync-facts
    gcloud run deploy kinora-assistant --source . --region us-east1 \
      --allow-unauthenticated --no-cpu-throttling --max-instances 1 \
      --set-env-vars ASSISTANT_MODE=test,SPRUCE_ACCESS_ID=...,SPRUCE_SECRET_KEY=...,SPRUCE_PAGE_MEMBER_IDS=...,ANTHROPIC_API_KEY=...

`--allow-unauthenticated` lets Spruce reach it; every request is still checked against Spruce's
signature. `--no-cpu-throttling` lets it finish talking to Claude after it answers Spruce.
`--max-instances 1` keeps one copy running so it never answers the same message twice.

The command prints a web address like `https://kinora-assistant-xxxx.run.app`. Open it: it should say
"Kinora assistant is running (test mode)."

### 5. Connect Spruce to the assistant

    curl -X POST https://api.sprucehealth.com/v1/webhooks/endpoints \
      -H "Authorization: Bearer $(printf '%s' "ACCESS_ID:SECRET_KEY" | base64)" \
      -H "Content-Type: application/json" \
      -d '{"name":"Kinora assistant","url":"https://YOUR-ADDRESS.run.app/spruce-webhook"}'

Copy the `value` under `signingSecrets` from the answer. It is shown only once. Then:

    gcloud run services update kinora-assistant --region us-east1 \
      --update-env-vars SPRUCE_WEBHOOK_SECRET=...

Text the practice number from your own phone. Within a minute a note starting with "🤖 Assistant (test
mode" should appear in that Spruce conversation.

## Going live

After a week or two of good suggestions:

    gcloud run services update kinora-assistant --region us-east1 --update-env-vars ASSISTANT_MODE=live

To pause it, set `ASSISTANT_MODE=test` the same way.

## Changing what it knows

Prices, hours, links and FAQs come from the website's `content.json`, so a website edit updates both.
Add anything else to `extra-facts.md`. After either change, run `npm run sync-facts` and the
`gcloud run deploy` command again.

## Checking it on your computer

    npm test                         # automatic checks, no accounts needed
    ant auth login                   # or set ANTHROPIC_API_KEY
    npm run try                      # sample conversations through Claude (made-up patients only)
