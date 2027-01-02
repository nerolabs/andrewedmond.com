# Build your own voice language tutor and table interpreter

A free prompt from andrewedmond.com/tools. It builds a private app that you talk to on your phone:

- **A tutor.** You speak, it speaks back, in the language you're learning. It plays real-life roles (the café, the
  pharmacy, the plumber), corrects you gently, remembers your mistakes and brings them back.
- **A table interpreter.** You put the phone on the table. You tap your language and talk, and it says it in theirs.
  They tap theirs, and you hear yours.

The app runs on your own Mac or Windows computer. Your phone reaches it privately through Tailscale, and you add it to
your home screen like an app.

This prompt is written from a tutor I built and use on a Mac and an iPhone. The prompt itself hasn't yet been run
from scratch, and Windows and Android are untested.

## Before you start

It's for personal use. You need:

- A Mac or Windows computer that can stay on and plugged in.
- An iPhone or Android phone.
- An AI coding agent: **Claude Code** (with a Claude subscription) or **Codex** (with a ChatGPT subscription).
- An **OpenAI API account with prepaid credit**. This is separate from ChatGPT. The voices run on it.
- A free **Tailscale** account.

**What it costs to run.** The tutor's voice costs about $0.05 a minute while you talk, and about $0.02 a minute while
it waits, plus a little for the text models that review each session. The interpreter costs more: heavy use over a
family day can run to several dollars. Setup uses prepaid credit with auto-recharge off, plus a monthly limit, so the
most you can spend is roughly the credit you've added. The app also ends sessions you forget to close.

**AI interpreting makes mistakes.** For medical, legal or official matters, use a professional interpreter or check
anything important.

## How to use this prompt

1. Read it first. It asks your agent to install software and run a server on your computer.
2. Make an empty folder, for example `language-tutor`, and open your agent in it.
3. Paste everything below the line into the agent.
4. Answer its questions. Most of the setup is creating accounts and installing apps.

Never paste an API key into the chat. The agent tells you which file to put it in.

---

# Instructions for the AI agent

You are building a private, voice-first language tutor and table interpreter for one person (optionally a household).
It's a web app (PWA) served from this computer and used mostly from a phone. Work through the phases in order. Ask
before anything that installs software machine-wide, creates an account, spends money, or runs in the background.

## Rules that hold throughout

- **Verify before you use it.** Model IDs, voices, endpoints, parameters, prices and CLI syntax change often. Check
  each against the provider's current docs before you write code. Record what you checked and the date in
  `providers.yaml` (see below). The details in this prompt were correct on 30 December 2026. Treat them as leads, not
  facts.
- **The OpenAI key never leaves the server.** It lives in `.env`, which the user fills in themselves. Never print it,
  log it, echo it, or send it to the browser. The browser never gets a long-lived credential.
- **Private by default.** The server listens on 127.0.0.1 only. Tailscale Serve is the only way in. Never use
  Tailscale Funnel or any public tunnel: anyone who found the link could spend the user's credit.
- **Never send CORS headers.** Every endpoint that changes state or starts a paid session requires an exact allowed
  Origin and a JSON body.
- **Other people's speech is not stored.** The interpreter stores nothing about the conversation (details below).
- **Plain language for the user.** The user may never have used a terminal. Tell them exactly what to click and
  type, one step at a time, and check each step worked before moving on.

## Phase 1: Interview

Ask these questions, a few at a time. Save the answers in `config/profile.yaml`. This file stays on this computer.

1. The user's name, and the language they speak best.
2. The language they're learning, and which variety. For example: Spain or Latin American Spanish, European or
   Brazilian Portuguese, France or Quebec French.
3. Their level, in plain words: "complete beginner", "I can order a coffee", "I can chat slowly", "I'm fairly
   fluent".
4. Where they live or are going, and the real situations they need the language for: shops, doctor, school,
   neighbours, work, a partner's family. Use these to write the role-play scenarios. Suggest 10. Let them edit the
   list.
5. A name for the tutor, and a voice. List the voices the current OpenAI docs offer for the target language. Say
   which sound native to the chosen variety.
6. Mac or Windows, and iPhone or Android.
7. Which features to build. Show the menu in Phase 2 with your recommendation. The default is everything except
   where noted.
8. A monthly spending limit for the OpenAI project. Suggest $20 to start.

## Phase 2: Feature menu

Show this menu. Everything is on by default. Explain what each item adds in setup time, running cost and
complexity, so the user can pick a simpler build.

| Feature | Default | What it adds |
|---|---|---|
| Tutor: free conversation | On (required) | The core voice session. |
| Tutor: role-play scenarios | On | The tutor plays the other person in the user's real situations. |
| Tutor: review of past mistakes | On | Needs memory (below). |
| Tutor: listening practice | On | The tutor tells a short local story at the user's level, asks about it, and has them retell it. |
| Table interpreter | On | Two-way interpreting at a table. Costs more per hour than the tutor. |
| Memory and progress | On | After each session, a text model reviews the transcript: errors, vocabulary, weak patterns, a progress page, and a brief for the next session. Costs cents per session. |
| Can-do checklist | On | A level map (for example A1–A2 on the CEFR) written for the target language. Progress is proposed from evidence; only the learner ticks it. Needs memory. |
| Recordings of your own voice | Off until the user turns it on in the app | Lets the learner hear themselves back. Their mic only, deleted after 90 days. |
| Household (more than one learner) | Off | Each person signs in to Tailscale with their own account and gets their own private data. |
| Weekly progress email | Off | The most setup: an email sending service, a domain you own, and DNS records. The in-app progress page covers the same ground with no setup. |
| Run in the background | On, with the user's yes | Starts the server when the computer starts, and keeps the computer awake while plugged in. |

## Phase 3: Accounts and keys

Walk the user through each step and wait for them to confirm it.

1. **OpenAI.**
   - Create a new **project** just for this app.
   - In that project's settings, set a **monthly spend limit** and turn on **Enforce a hard limit**.
   - Create an API key in that project. If the dashboard offers one, set a **hard monthly limit on the key** too.
   - Under billing, use **prepaid credit with auto-recharge off**. OpenAI's docs say enforcement of hard limits "is
     not instantaneous", so prepaid credit is the real backstop.
   - Before any key exists, create `.gitignore` with `.env` and `data/` in it.
   - The user pastes the key into `.env` themselves, as `OPENAI_API_KEY=...`. You never open or read `.env`.
   - Check the key with a small script in the app (for example `npm run check-key`) that makes one cheap request and
     prints only "works" or "refused".
2. **Tailscale.**
   - Install Tailscale on the computer and the phone. Sign in to the same account on both.
   - In the Tailscale admin console, turn on **MagicDNS** and **HTTPS certificates**.
   - The free Personal plan covers this: up to 6 users, unlimited devices, for non-commercial use.
   - Record the owner's Tailscale login in `config/profile.yaml`. The app lets in only that login (see Identity).
3. **Only if chosen: the email service.** Use a transactional email provider with a sending-only key. Walk the user
   through verifying a domain they own. If they don't own one, recommend the in-app progress page instead.

## Phase 4: Build

### Stack

- Node.js (current LTS or newer) with TypeScript, a small HTTP server, and SQLite.
- A PWA client bundled with esbuild. No framework needed.
- One SQLite database per learner, under `data/<learner>/`, so deleting a learner's data is deleting one folder.
- `providers.yaml`: model IDs, voices, prices, and the date each was verified, with source links.
- Prompts in `prompts/` as plain files, re-read at each session start, so edits need no restart.
- **Identity, even for one learner.** A Personal tailnet can have up to six users, so being on the tailnet isn't
  enough. Check each request's Tailscale login: Tailscale Serve can pass the signed-in user in request headers (check
  the current docs for the header names). Only the owner's login gets in, or each mapped learner's in household mode.
  Fail closed: a missing header, an unknown login or a tagged device gets no access. Never fall back to a default
  learner.
- **Transcripts** are kept for a period the user picks at setup (default 12 months), enforced in code. Each session in
  the history can be deleted on its own, which removes its transcript.

### Sessions that end themselves

A forgotten session keeps billing. Standby costs about $0.02 a minute, so a session left open overnight in a pocket
costs about $10. In code, for both the tutor and the interpreter:

- End the session after a few minutes of silence.
- Enforce a hard maximum: about 30 minutes for a tutor session, 2 hours for the interpreter.
- End it when the app goes to the background or the screen locks.
- Rate-limit session starts per learner (for example 60 an hour). Every start is a paid session.
- Tests for the server and the session protocols. A `check` script runs typecheck, tests and build.

### Voice models

At the time of writing, OpenAI has two realtime voice APIs. Check both against the current docs.

- **Tutor: GPT-Live** (at writing, `gpt-live-1.2`, `POST /v1/live/sessions`).
  - It's full-duplex and cheaper per minute.
  - The browser creates a WebRTC offer and sends it to your server. Your server forwards it to OpenAI with the key
    and returns the answer.
  - Set low speech eagerness, so it waits for a learner who pauses to think.
  - Set an idle timeout (30 s) so it drops to the cheaper standby rate in silence.
  - It has no push-to-talk. For hold-to-talk, mute and unmute the session's input audio around each press.
- **Interpreter: GPT-Realtime** (at writing, `gpt-realtime-2.1`).
  - Your server mints a short-lived client secret (`POST /v1/realtime/client_secrets`).
  - Your server then posts the browser's offer to `POST /v1/realtime/calls` with that secret.
  - No credential reaches the browser in either flow. Audio goes directly between the phone and OpenAI.
- Check the deprecation dates of every model you choose. Avoid any that shut down within a year.

### The tutor

- The system prompt is a template: tutor name, learner name, level, a paragraph about the learner's life, and the
  brief from the last session. Write it in English, with the target language and variety as parameters.
- **Behaviour:**
  - Speak the target language by default, slowly, at the learner's level.
  - Ask one question at a time, then wait.
  - Let the learner talk most of the time.
  - Long pauses are normal. Never fill a silence or finish the learner's sentence.
  - If they're stuck, give one small hint: a starter phrase or two choices.
  - Correct by recasting: say the sentence correctly, ask them to repeat it once, and carry on.
  - At most one correction per turn. No grammar lectures mid-conversation.
  - Honour spoken commands in the target language: slower, repeat, explain in the learner's language (two
    sentences, then back), start again, and finish. Translate these command words into the target language.
  - Sessions run 10–15 minutes. To finish, name three things to remember, then say goodbye.
- **Activities:** each adds a paragraph to the prompt.
  - Conversation.
  - Role-play: set the scene in one sentence, play the other person, and stay in role. When the task is done, step
    out, say what went well, and offer to run it again a little harder.
  - Review: practise the due items without reading the answer out first.
  - Listening: a short story (six to eight sentences) about everyday life where the learner lives, optionally in
    the local accent. Then three simple questions, one at a time. Then the learner retells it in their own words.
- **Screen:** the activity and scenario pickers, a big start/stop button, optional hold-to-talk, and a live
  transcript. An "End" button finishes the session.

### Memory and progress (if chosen)

- After a session, a **reviewer** reads the transcript and returns JSON against a schema:
  - errors, each with what was said, the correction, a category, a pattern key and a one-line explanation;
  - vocabulary the learner lacked;
  - which due items they now got right;
  - structures they avoided (only with clear evidence);
  - can-do evidence;
  - how often they switched to their own language;
  - a short recap for the learner, in their own language;
  - a brief for next session: three review items, one new structure, one scenario.
- **Which model does the reviewing:**
  - If the user has Claude Code, use `claude -p` with no tools, the transcript on stdin, a JSON schema, and a
    temporary working directory.
  - Otherwise use a cheap OpenAI text model with structured outputs, on the same key.
  - Either way, the reviewer gets no file or shell access.
- The reviewer assesses only the learner's speech. It never quotes or describes anyone else heard in the background,
  and never describes anyone's voice.
- Errors go into a spaced-repetition queue (Leitner boxes). Due items feed the Review activity and the next brief.
- **The progress page shows:**
  - weak patterns;
  - the can-do checklist;
  - recent recaps;
  - trends: words per turn, the learner's share of the talk, median pause before speaking, and switches to their
    own language.
- Failed reviews are marked and retried at the next server start.

### The table interpreter (if chosen)

- **Layout:**
  - The phone lies flat on the table, in split screen.
  - The top half faces the other person, upside down. It has a big button in their language.
  - The bottom half has the user's button.
  - Each half shows captions of what was said and the interpretation, rendered as text, never as HTML.
- **Turns:**
  - Tap your language, speak, and tap again to finish. Only then does it interpret.
  - While a turn is live, a ✕ beside its button cancels it. Nothing is committed, sent or billed.
  - Tapping the other language mid-turn cancels the live turn and starts theirs. This is for the moment you realise
    someone else is already talking.
- **One GPT-Realtime session for both directions.** Design it for the prompt cache, which cuts input cost by about
  half:
  - Set the instructions once at session start. Never change them mid-session: a mid-session `session.update` breaks
    the cache.
  - Never send per-response `instructions`. They replace the whole session prompt.
  - Turn off automatic turn detection.
  - At the end of a turn: commit the audio buffer, then append a one-line system message ("Last turn: Spanish.
    Interpret it into English."), then send `response.create` with nothing else.
  - Set transcription once, with both languages in the `languages` list.
  - Keep 4–8 earlier turns as context. When there are 8, delete whole turns down to 4 at once, not one item at a
    time.
- **The prompt:**
  - You are an interpreter, never a participant.
  - Say only the interpretation, in the first person.
  - Never answer a question. Interpret it.
  - Keep the tone, jokes and warmth, and render idioms by meaning.
  - Use the chosen variety of the target language.
  - Use earlier turns for names and references.
  - If the audio is unclear, ask for a repeat in the speaker's own language.
- **Privacy:**
  - Store nothing about the conversation: no transcript, recording, review or session row.
  - The server log records only that the interpreter started.
  - Before the other person's first turn, their half of the screen shows, in their language: "An AI interprets this
    conversation. Your voice is sent to OpenAI to translate it, and isn't saved on this phone."
  - On the interpreter's first run, the user's half says: "AI interpreting makes mistakes. For medical, legal or
    official matters, use a professional interpreter or check anything important."
  - One opt-in, off by default: save the user's own lines and their interpretations as vocabulary for Review. Never
    the other people's lines.
- Interpreter starts share the start rate limit above. It's a spending endpoint.

### Recordings (if chosen)

- Record only the learner's own microphone, never the tutor or the room.
- Safari records `audio/mp4`; Chrome records `audio/webm`.
- Recordings are off until the learner turns them on in Settings, for themselves only.
- Delete each recording after 90 days, enforced in code. Delete removes the file and its database row.
- Serve audio only to the app's own origin, with byte-range support (Safari needs it), under random file names.
- Never build speaker models, voice embeddings or speaker labels.

### Household (if chosen)

- Map each learner's Tailscale login to a learner in `config/learners.yaml`.
- The identity check above applies to every learner.
- Before an added learner's recording opt-in, show: "Private in the app. Your data is stored on <owner>'s computer."
- A child using a parent's phone counts as the parent. Say so in the README. Check OpenAI's current terms on users
  under 13 and tell the owner what they say.
- Learners never see each other's transcripts or recordings. A progress summary is shared only if that learner turns
  sharing on.

### Weekly email (if chosen)

A short progress email each Monday: what went well, the top patterns to work on, and the minutes practised. Each
learner can turn theirs off in Settings. Without the email keys in `.env`, write a preview file instead of sending.

### Settings screen

- Recordings on/off, sharing on/off (household only), and weekly email on/off (if built).
- Transcript retention (from setup), shown and changeable.
- Delete all my data. Confirm in the app first.

### Phone and PWA details that matter

- **The microphone needs HTTPS.** Tailscale Serve provides it on `https://<computer>.<tailnet>.ts.net`.
- **Manifest and icons:** a web app manifest with 192 px and 512 px icons, `display: standalone`, and the Apple touch
  icon and meta tags, so it installs as an app on both platforms.
- **Service worker:** version the cache name and bump it with every client change. Serve static files with
  `no-cache`, so phones pick up new builds after the app is closed and reopened.
- **Keep the screen on during sessions and the interpreter:**
  - Request a Screen Wake Lock inside the tap handler, before any `await`.
  - Re-acquire it when it's released and when the page becomes visible again.
  - As a fallback for iOS, loop a tiny silent, muted, `playsinline` video, served from a `blob:` URL (allow
    `media-src 'self' blob:` in the CSP).
- **One microphone stream:** call `getUserMedia` once and share the track. On iOS, a second call can silence the
  first.
- **No auto-translate:** mark target-language UI text with `translate="no"`, or the browser "helpfully" translates it.
- **Offline banner:** if the computer is asleep or off, the app says so plainly instead of hanging.

## Phase 5: Run it

1. **Serve it privately.** Check the installed Tailscale version first: the `tailscale serve` syntax changed in
   version 1.52. Point Serve at the app's local port, in the background. On Windows, run it from an Administrator
   terminal.
2. **Keep it running (with the user's yes).**
   - **Mac:** a LaunchAgent for the server. In System Settings, set the computer not to sleep while plugged in.
   - **Windows:** a Task Scheduler task at logon for the server. Set the power plan not to sleep while plugged in.
   - Tell the user that if the computer restarts and waits at a login screen, the app is offline until they sign in.
3. **Put it on the phone.**
   - **iPhone:** open the Tailscale app and make sure it says Connected. In Safari, open the app's ts.net address,
     tap Share, then Add to Home Screen. Open it from the home screen and allow the microphone.
   - **Android:** open the Tailscale app and make sure it says Connected. In Chrome, open the app's ts.net address,
     open the ⋮ menu, then Install app (or Add to Home screen). Allow the microphone.
4. **On mobile data:** only the app's start-up requests go through Tailscale to the computer. The voice audio goes
   directly between the phone and OpenAI. So the app works away from home, as long as Tailscale is connected on the
   phone and the computer is awake.

## Phase 6: Check it works

Run the `check` script, then walk the user through each of these on their phone:

1. A two-minute tutor session. The tutor waits through a pause, and corrects one mistake by recasting.
2. One role-play from their scenario list.
3. If memory is on: after the session, a recap appears, and the progress page updates.
4. If the interpreter is on:
   - one turn in each direction;
   - one cancel with ✕;
   - one takeover by tapping the other language mid-turn.
5. The screen stays on during a session.
6. In the OpenAI dashboard, the spending limit shows as set on the project, and on the key if the dashboard offers
   one. Auto-recharge is off.
7. A session left silent ends by itself. Lower the silence limit for this test, then put it back.

Fix anything that fails, then check it again.

## Phase 7: Hand over

Write `README.md` for the user. Include:

- How to open the app.
- How to restart the server.
- Where the data lives, and how to delete it.
- How to change the tutor's prompt.
- How to check spending.
- About the interpreter: "Where the law requires everyone's agreement, and whenever someone says no, don't use the
  interpreter."
- If household mode is on: a child using a parent's phone counts as the parent.
- How to update a model ID when OpenAI retires one: ask an AI agent to check `providers.yaml` against the current
  docs.

---

Free, as is, with no warranty. You're responsible for your own accounts, costs and local laws. Not affiliated with
OpenAI, Anthropic or Tailscale.
