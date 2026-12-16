#!/usr/bin/env node
/* ==========================================================================
   build.mjs — dependency-free static site generator for andrewedmond.com.

   Reads:   content/pages/*.md   page copy, as named front-matter slots
            notes/_posts/*.md    Lab Notes
   Writes:  _site/               the whole deployable site (gitignored)

   Every build also checks the content: required front matter, photos that
   exist, LinkedIn URLs, unique slugs, and every internal link. Any problem
   fails the build, so a bad note never reaches the live site.

   No npm dependencies. Run with:  node build.mjs
   Preview with:                   python3 -m http.server -d _site 8765
   Authoring guide: content/README.md (Lab Notes, page copy)
   ========================================================================== */

import {
  readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, rmSync, cpSync, statSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, "_site");
const SITE = "https://www.andrewedmond.com";
const AUTHOR = "Andrew Edmond";
// Who Andrew is, for search engines (JSON-LD). Profiles from MFL Marketing's registry/socials.yaml (24 Nov 2026).
const PERSON = {
  "@type": "Person",
  "@id": "https://www.andrewedmond.com/#person",
  name: "Andrew Edmond",
  url: "https://www.andrewedmond.com/",
  jobTitle: "Founder",
  worksFor: { "@type": "Organization", name: "Mad Fiddler Labs", url: "https://madfiddlerlabs.com" },
  sameAs: [
    "https://www.linkedin.com/in/andrewedmond/",
    "https://www.youtube.com/@AndrewEdmondCTO",
    "https://x.com/nerolabs",
    "https://github.com/nerolabs",
  ],
};
// Pages that don't carry PERSON in full point at it with this: Google wants author's @type and name on the page itself.
const PERSON_REF = { "@type": "Person", "@id": PERSON["@id"], name: PERSON.name, url: PERSON.url };
const ldJson = (data) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c")}</script>\n`;
// IndexNow (Bing and others): the key is public by design; the deploy job pings with it.
const INDEXNOW_KEY = "4f8c1888ab6b862c059c1b45709a1166";
const LINKEDIN = "https://www.linkedin.com/in/andrewedmond";
const POSTHOG_KEY = "phc_BMejvK5GHnQV9qCFDDEHWrhjuZfbqV86JzVY5oScUgBu"; // project 237800, EU

// Borehole's "Hire us" page, where the diligence practice now lives. Keep in
// step with worker/index.js, which 301s /fractional/ there.
const BOREHOLE_HIRE = "https://borehole.dev/hire-us";
// Cloudflare Turnstile, the sign-up form's spam check. The site key is public.
// A local build can use Cloudflare's always-pass test key instead.
const TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY || "0x4AAAAAAF8yD_4JzlmVxipx";
// The old home page's section anchors. Browsers never send #fragments to the
// server, so no host can redirect them; a script on the new home page does.
// The section ids on Borehole's side come from the Borehole build (11 Nov).
const OLD_HOME_ANCHORS = {
  summary: BOREHOLE_HIRE,
  framework: `${BOREHOLE_HIRE}#dimensions`,
  scope: `${BOREHOLE_HIRE}#engagements`,
  evidence: `${BOREHOLE_HIRE}#who`,
  background: `${BOREHOLE_HIRE}#who`,
  contact: "/work-with-me/",
};
// Files and folders copied into _site as they are.
const STATIC = ["favicon.svg", "apple-touch-icon.png", "og.png", "assets", "notes/assets", "podcast/assets"];

/* ------------------------------------------------------------ check report */
const errors = [];
const warnings = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

/* ----------------------------------------------------------------- helpers */
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const escAttr = (s) => esc(s).replace(/'/g, "&#39;");

// RFC-822 date for RSS, computed without locale surprises.
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function rfc822(dateStr) {
  const d = new Date(dateStr + "T09:00:00Z");
  const p = (n) => String(n).padStart(2, "0");
  return `${DOW[d.getUTCDay()]}, ${p(d.getUTCDate())} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()} 09:00:00 +0000`;
}
function humanDate(dateStr) {
  const d = new Date(dateStr + "T09:00:00Z");
  return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
const absUrl = (path) => (/^https?:\/\//.test(path) ? path : SITE + path);

function write(path, content) {
  const file = join(OUT, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/* --------------------------------------------------- front-matter parsing */
function parseFrontMatter(raw, where) {
  const m = raw.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) { fail(where, "missing front-matter fence (--- ... ---)"); return { meta: {}, body: "" }; }
  const meta = {};
  for (const line of m[1].split("\n")) {
    if (!line.trim()) continue;
    const i = line.indexOf(":");
    if (i === -1) { fail(where, `front-matter line has no "key:": ${line}`); continue; }
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    meta[key] = val;
  }
  return { meta, body: m[2] };
}

/* --------------------------------------------------------- markdown → html
   Deliberately small: supports exactly what notes here use — headings,
   paragraphs, bold/italic/code, links, images, ordered & unordered lists,
   blockquotes, horizontal rules. Extend consciously if a post needs more. */

// Typographic pass — runs on raw text BEFORE escaping and never on URLs
// (links/images are stashed first). Curly quotes, dashes, ellipses.
function smart(x) {
  return x
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/\.\.\./g, "…")
    .replace(/"([^"]*)"/g, "“$1”")
    .replace(/(\w)'(\w)/g, "$1’$2")
    .replace(/'/g, "’");
}
// bold → italic → code, on already-escaped text
function emph(x) {
  return x
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}
// Inline pass. Links/images are stashed as @@S<n>@@ tokens (a marker that
// never appears in prose) so typography/escaping/emphasis can't corrupt URLs.
function inline(text) {
  const stash = [];
  const T = (html) => { stash.push(html); return `@@S${stash.length - 1}@@`; };
  let s = String(text)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
      (_, alt, src, title) => T(`<img src="${escAttr(src)}" alt="${escAttr(alt)}"${title ? ` title="${escAttr(title)}"` : ""}>`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
      (_, t, href) => T(`<a href="${escAttr(href)}">${emph(esc(smart(t)))}</a>`));
  s = emph(esc(smart(s)));
  return s.replace(/@@S(\d+)@@/g, (_, i) => stash[+i]);
}

function renderMarkdown(md) {
  const blocks = md.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const out = [];
  for (const raw of blocks) {
    const block = raw.replace(/\n+$/, "");
    if (!block.trim()) continue;
    const lines = block.split("\n");

    // raw HTML block (passthrough) — native figures/cards authored in the post
    if (block.trimStart().startsWith("<")) { out.push(block); continue; }

    // horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(block.trim())) { out.push("<hr>"); continue; }

    // heading
    const h = block.match(/^(#{1,4})\s+(.*)$/);
    if (h && lines.length === 1) { const n = h[1].length; out.push(`<h${n}>${inline(h[2])}</h${n}>`); continue; }

    // standalone image  ![alt](src "caption")  → figure
    const img = block.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (img) {
      const [, alt, src, cap] = img;
      out.push(
        `<figure><img src="${escAttr(src)}" alt="${escAttr(alt)}">` +
        (cap ? `<figcaption>${inline(cap)}</figcaption>` : "") + `</figure>`
      );
      continue;
    }

    // blockquote (every line starts with >)
    if (lines.every((l) => /^>\s?/.test(l))) {
      const inner = inline(lines.map((l) => l.replace(/^>\s?/, "")).join(" "));
      out.push(`<blockquote><p>${inner}</p></blockquote>`);
      continue;
    }

    // unordered list
    if (lines.every((l) => /^[-*]\s+/.test(l))) {
      const items = lines.map((l) => `<li>${inline(l.replace(/^[-*]\s+/, ""))}</li>`).join("");
      out.push(`<ul>${items}</ul>`);
      continue;
    }

    // ordered list
    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      const items = lines.map((l) => `<li>${inline(l.replace(/^\d+\.\s+/, ""))}</li>`).join("");
      out.push(`<ol>${items}</ol>`);
      continue;
    }

    // paragraph (soft-wrap newlines to spaces)
    out.push(`<p>${inline(lines.join(" "))}</p>`);
  }
  return out.join("\n");
}

/* ------------------------------------------------------------ content load */
function loadPage(name, required) {
  const file = join(ROOT, "content/pages", `${name}.md`);
  const where = relative(ROOT, file);
  if (!existsSync(file)) { fail(where, "file missing"); return { meta: {}, body: "" }; }
  const page = parseFrontMatter(readFileSync(file, "utf8"), where);
  for (const k of required) if (!page.meta[k]) fail(where, `slot "${k}" is empty`);
  const unknown = Object.keys(page.meta).filter((k) => !required.includes(k) && !OPTIONAL_SLOTS[name]?.includes(k));
  for (const k of unknown) fail(where, `unknown slot "${k}" (check the spelling)`);
  return page;
}
// home: heading = the sign-up box title (falls back to the button text).
const OPTIONAL_SLOTS = { studio: ["intro"], privacy: [], home: ["heading"], "next-note": ["date", "signup", "button"] };

// Episode pages' sign-up box can name next Tuesday's note (content/pages/next-note.md). It shows only while that
// note is still to come: once a note dated on or after it is published, or the date has passed, the box goes back
// to the home page's line. Empty slots also mean the home page's line.
let NEXT_BOX;
function nextNoteBox(notes) {
  const where = "content/pages/next-note.md";
  const { date, signup: line, button } = loadPage("next-note", []).meta;
  if (!date && !line && !button) return undefined;
  if (!date || !line || !button) { fail(where, "set date, signup and button together, or leave all three empty"); return undefined; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { fail(where, "date must look like 2026-12-15"); return undefined; }
  if (new Date(`${date}T12:00:00Z`).getUTCDay() !== 2) warn(where, `${date} isn't a Tuesday`);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  if (notes.some((n) => n.meta.date >= date)) { warn(where, `a note dated ${date} or later is published, so episode pages use the home page's line`); return undefined; }
  if (today > date) { warn(where, `${date} has passed, so episode pages use the home page's line`); return undefined; }
  return { line, button };
}

// Studio brands: one Markdown list item per brand, "- [Name](https://url): one line".
function parseBrands(body, where) {
  const brands = [];
  for (const line of body.split("\n")) {
    if (!line.trim()) continue;
    const m = line.match(/^[-*]\s+\[([^\]]+)\]\((https:\/\/[^)\s]+)\):\s+(.+)$/);
    if (!m) { fail(where, `brand line must look like "- [Name](https://url): one line": ${line}`); continue; }
    brands.push({ name: m[1], url: m[2], line: m[3], host: new URL(m[2]).host.replace(/^www\./, "") });
  }
  if (!brands.length) fail(where, "no brands listed");
  return brands;
}

const NOTE_REQUIRED = ["title", "slug", "date", "photo", "photoAlt", "description"];
// linkedin: the post's URL; leave it out until the post exists (no "Comment on LinkedIn" link).
// tool: a tool's slug from content/tools/; the note then ends with its download beside the sign-up.
// photoCaption: a short line under the photo, e.g. to say an image is AI-made.
// shareImage: a 1200x630 crop for link previews (LinkedIn, X); without it, previews use the photo.
// podcast: an episode's slug, on a note that announces that episode. Announcement notes never take the home page's
// Lab Note card: that card is always the latest written note.
// video: /notes/assets/<file>.mp4, shown in place of the photo, which becomes its poster (Andrew, 8 Dec 2026).
// The Worker serves it in byte ranges (worker/range.js); email shows the photo with a link to watch it on the site.
// youtube: a YouTube ID or watch URL, played like an episode: the photo with a play button, and nothing loads from
// YouTube until the reader presses play (16 Dec 2026). A note takes video or youtube, not both.
// poster: an image the video's shape, for a video or youtube that isn't the photo's shape (a 4:5 cut beside a 16:9
// photo). The player takes the poster's shape. A youtube.com/shorts/<id> URL always needs one (16 Dec 2026).
// The photo still makes the home card, the feed, the email and link previews.
const NOTE_OPTIONAL = ["dek", "linkedin", "tool", "photoCaption", "shareImage", "podcast", "video", "youtube", "poster"];
const VIDEO_MAX = 25 * 1024 * 1024; // Cloudflare's per-file limit for static assets

function loadNotes(dir) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return [];
  const notes = [];
  const slugs = new Set();
  for (const file of readdirSync(abs).filter((f) => f.endsWith(".md")).sort()) {
    const where = `${dir}/${file}`;
    const { meta, body } = parseFrontMatter(readFileSync(join(abs, file), "utf8"), where);
    for (const k of NOTE_REQUIRED) if (!meta[k]) fail(where, `front matter needs "${k}"`);
    for (const k of Object.keys(meta)) if (![...NOTE_REQUIRED, ...NOTE_OPTIONAL].includes(k)) fail(where, `unknown front-matter field "${k}" (check the spelling)`);
    if (meta.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(meta.slug)) fail(where, `slug "${meta.slug}" must be lowercase words joined by hyphens`);
    if (meta.slug && slugs.has(meta.slug)) fail(where, `slug "${meta.slug}" is already used`);
    slugs.add(meta.slug);
    if (meta.date && (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date) || isNaN(new Date(meta.date)))) fail(where, `date "${meta.date}" must be YYYY-MM-DD`);
    if (meta.date && meta.slug && file !== `${meta.date}-${meta.slug}.md`) fail(where, `file name must be ${meta.date}-${meta.slug}.md`);
    if (meta.linkedin && !/^https:\/\/(www\.)?linkedin\.com\/\S+$/.test(meta.linkedin)) fail(where, `linkedin must be a https://www.linkedin.com/... URL`);
    if (meta.photo) {
      if (!/^\/notes\/assets\/[^/]+\.(jpe?g|png|webp)$/i.test(meta.photo)) fail(where, `photo must be /notes/assets/<file>.jpg (or .png, .webp)`);
      else if (!existsSync(join(ROOT, meta.photo))) fail(where, `photo ${meta.photo} doesn't exist`);
      else if (statSync(join(ROOT, meta.photo)).size > 600 * 1024) warn(where, `photo ${meta.photo} is over 600 KB; aim for under 400 KB`);
    }
    if (meta.shareImage && (!/^\/notes\/assets\/[^/]+\.(jpe?g|png)$/i.test(meta.shareImage) || !existsSync(join(ROOT, meta.shareImage)))) fail(where, `shareImage must be an existing /notes/assets/<file>.jpg`);
    if (meta.video) {
      if (!/^\/notes\/assets\/[^/]+\.mp4$/.test(meta.video)) fail(where, `video must be /notes/assets/<file>.mp4`);
      else if (!existsSync(join(ROOT, meta.video))) fail(where, `video ${meta.video} doesn't exist`);
      else if (statSync(join(ROOT, meta.video)).size > VIDEO_MAX) fail(where, `video ${meta.video} is over 25 MB, the most Cloudflare serves; re-encode it smaller`);
      else if (statSync(join(ROOT, meta.video)).size > 20 * 1024 * 1024) warn(where, `video ${meta.video} is over 20 MB; aim for under 15 MB`);
    }
    const youtube = meta.youtube ? youtubeId(meta.youtube) : "";
    if (meta.youtube && !youtube) fail(where, `youtube must be the video's ID, its https://www.youtube.com/watch?v=... URL, or a https://www.youtube.com/shorts/... URL`);
    if (meta.youtube && meta.video) fail(where, `use video or youtube, not both`);
    const tall = /\/shorts\//.test(meta.youtube || "");
    if (tall && !meta.poster) fail(where, `a YouTube Short needs poster: a 9:16 image in /notes/assets/ for its play button`);
    if (meta.poster && !meta.youtube && !meta.video) fail(where, `poster is only for video or youtube`);
    if (meta.poster && !existsSync(join(ROOT, meta.poster))) fail(where, `poster ${meta.poster} doesn't exist`);
    if (/^\s*</m.test(body)) warn(where, "raw HTML in the body; ask the build before using it");
    notes.push({ file, meta, body, youtube, html: renderMarkdown(body) });
  }
  // newest first
  return notes.sort((a, b) => (a.meta.date < b.meta.date ? 1 : a.meta.date > b.meta.date ? -1 : 0));
}

const postUrl = (p) => `/notes/${p.meta.slug}/`;

/* ------------------------------------------------------------ podcast
   One file per episode: podcast/_episodes/YYYY-MM-DD-<slug>.md. Front matter holds the slots; the body holds
   "## Summary", "## Chapters", "## Links", "## Shorts" and "## Transcript". Images live in podcast/assets/. */
const EP_REQUIRED = ["title", "slug", "date", "episode", "guest", "youtube", "description", "photo", "photoAlt"];
// guestRole: one line after the guest's name. duration: h:mm:ss or m:ss. linkedin: the post's URL.
// shareImage: a 1200x630 crop for link previews; without it, previews use the photo.
// full: the full episode's YouTube ID or URL, when the page plays a shorter cut. Chapters and the transcript then
// belong to the full episode: chapter links open it on YouTube at their time.
const EP_OPTIONAL = ["guestRole", "duration", "linkedin", "shareImage", "full"];
const EP_SECTIONS = ["Summary", "Chapters", "Links", "Shorts", "Transcript"];
const EP_SECTIONS_REQUIRED = ["Summary"];
const TIME = /^(?:\d+:)?\d{1,2}:\d{2}$/;
const toSeconds = (t) => t.split(":").reduce((sum, n) => sum * 60 + Number(n), 0);
const isoDuration = (t) => {
  const n = toSeconds(t);
  return `PT${Math.floor(n / 3600) ? `${Math.floor(n / 3600)}H` : ""}${Math.floor((n % 3600) / 60)}M${n % 60}S`;
};
// The YouTube video ID, from a bare ID or any watch, youtu.be, embed or live URL.
function youtubeId(v) {
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  const m = String(v).match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#].*)?$/);
  return m ? m[1] : "";
}

function loadEpisodes(dir) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return [];
  const eps = [];
  const slugs = new Set();
  const numbers = new Set();
  for (const file of readdirSync(abs).filter((f) => f.endsWith(".md")).sort()) {
    const where = `${dir}/${file}`;
    const { meta, body } = parseFrontMatter(readFileSync(join(abs, file), "utf8"), where);
    for (const k of EP_REQUIRED) if (!meta[k]) fail(where, `front matter needs "${k}"`);
    for (const k of Object.keys(meta)) if (![...EP_REQUIRED, ...EP_OPTIONAL].includes(k)) fail(where, `unknown front-matter field "${k}" (check the spelling)`);
    if (meta.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(meta.slug)) fail(where, `slug "${meta.slug}" must be lowercase words joined by hyphens`);
    if (meta.slug && slugs.has(meta.slug)) fail(where, `slug "${meta.slug}" is already used`);
    slugs.add(meta.slug);
    if (meta.date && (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date) || isNaN(new Date(meta.date)))) fail(where, `date "${meta.date}" must be YYYY-MM-DD`);
    if (meta.date && meta.slug && file !== `${meta.date}-${meta.slug}.md`) fail(where, `file name must be ${meta.date}-${meta.slug}.md`);
    if (meta.episode && !/^[1-9]\d*$/.test(meta.episode)) fail(where, `episode must be a whole number such as 1`);
    if (meta.episode && numbers.has(meta.episode)) fail(where, `episode ${meta.episode} is already used`);
    numbers.add(meta.episode);
    const youtube = meta.youtube ? youtubeId(meta.youtube) : "";
    if (meta.youtube && !youtube) fail(where, `youtube must be the video's ID, its https://www.youtube.com/watch?v=... URL, or a https://www.youtube.com/shorts/... URL`);
    const full = meta.full ? youtubeId(meta.full) : "";
    if (meta.full && !full) fail(where, `full must be the full episode's YouTube ID or its https://www.youtube.com/watch?v=... URL`);
    if (meta.duration && !TIME.test(meta.duration)) fail(where, `duration must look like 1:02:15 or 48:30`);
    if (meta.linkedin && !/^https:\/\/(www\.)?linkedin\.com\/\S+$/.test(meta.linkedin)) fail(where, `linkedin must be a https://www.linkedin.com/... URL`);
    if (meta.photo) {
      if (!/^\/podcast\/assets\/[^/]+\.(jpe?g|png|webp)$/i.test(meta.photo)) fail(where, `photo must be /podcast/assets/<file>.jpg (or .png, .webp)`);
      else if (!existsSync(join(ROOT, meta.photo))) fail(where, `photo ${meta.photo} doesn't exist`);
      else if (statSync(join(ROOT, meta.photo)).size > 600 * 1024) warn(where, `photo ${meta.photo} is over 600 KB; aim for under 400 KB`);
    }
    if (meta.shareImage && (!/^\/podcast\/assets\/[^/]+\.(jpe?g|png)$/i.test(meta.shareImage) || !existsSync(join(ROOT, meta.shareImage)))) fail(where, `shareImage must be an existing /podcast/assets/<file>.jpg`);

    // The body: "## <Section>" blocks. Use ### or lower inside a section (e.g. in the transcript).
    const sec = {};
    let cur = null;
    for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
      const h = line.match(/^##\s+(.+?)\s*$/);
      if (h) {
        cur = h[1];
        if (!EP_SECTIONS.includes(cur)) fail(where, `unknown section "## ${cur}" (use ${EP_SECTIONS.map((x) => `## ${x}`).join(", ")})`);
        if (sec[cur] !== undefined) fail(where, `section "## ${cur}" appears twice`);
        sec[cur] = "";
        continue;
      }
      if (cur) sec[cur] += line + "\n";
      else if (line.trim()) fail(where, `text before the first "## " section: ${line.slice(0, 60)}`);
    }
    for (const k of EP_SECTIONS_REQUIRED) if (!sec[k]?.trim()) fail(where, `body needs a "## ${k}" section`);
    if (/^\s*</m.test(body)) warn(where, "raw HTML in the body; ask the build before using it");

    // Chapters: one per line, "- 12:34 Title", in order, starting at 0:00 (YouTube's rule too).
    const chapters = [];
    for (const line of (sec.Chapters || "").split("\n")) {
      if (!line.trim()) continue;
      const m = line.match(/^\s*(?:[-*]\s+)?((?:\d+:)?\d{1,2}:\d{2})\s+(?:[-–—]\s+)?(.+?)\s*$/);
      if (!m) { fail(where, `chapter lines must look like "- 12:34 Title": ${line.trim()}`); continue; }
      chapters.push({ label: m[1], t: toSeconds(m[1]), title: m[2] });
    }
    if (chapters.length && chapters[0].t !== 0) fail(where, `the first chapter must start at 0:00`);
    for (let i = 1; i < chapters.length; i++) if (chapters[i].t <= chapters[i - 1].t) fail(where, `chapter ${chapters[i].label} is out of order`);

    // Shorts: list items linking to youtube.com/shorts/<id>.
    for (const line of (sec.Shorts || "").split("\n")) {
      if (!line.trim()) continue;
      if (!/^\s*[-*]\s+\[[^\]]+\]\(https:\/\/(www\.)?youtube\.com\/shorts\/[A-Za-z0-9_-]{11}\)\s*$/.test(line)) fail(where, `Shorts lines must look like "- [Title](https://www.youtube.com/shorts/<id>)": ${line.trim()}`);
    }
    // Links: the guest's own, https only.
    for (const [, href] of (sec.Links || "").matchAll(/\]\(([^)\s]+)\)/g)) if (!/^https:\/\//.test(href)) fail(where, `links must be https:// URLs: ${href}`);

    eps.push({
      file, meta, youtube, full, chapters,
      summary: renderMarkdown(sec.Summary || ""),
      links: sec.Links?.trim() ? renderMarkdown(sec.Links) : "",
      shorts: sec.Shorts?.trim() ? renderMarkdown(sec.Shorts) : "",
      transcript: renderMarkdown(sec.Transcript || ""),
    });
  }
  return eps.sort((a, b) => (a.meta.date < b.meta.date ? 1 : a.meta.date > b.meta.date ? -1 : 0));
}
const epUrl = (e) => `/podcast/${e.meta.slug}/`;
const ytWatch = (id, t = 0) => `https://www.youtube.com/watch?v=${id}${t ? `&t=${t}s` : ""}`;

// Tools: things people can download and use. content/tools/<slug>.md describes one; its file sits in content/tools/files/.
const TOOL_REQUIRED = ["title", "slug", "description", "file", "updated"];
function loadTools(dir) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return [];
  const tools = [];
  for (const file of readdirSync(abs).filter((f) => f.endsWith(".md")).sort()) {
    const where = `${dir}/${file}`;
    const { meta, body } = parseFrontMatter(readFileSync(join(abs, file), "utf8"), where);
    for (const k of TOOL_REQUIRED) if (!meta[k]) fail(where, `front matter needs "${k}"`);
    for (const k of Object.keys(meta)) if (!TOOL_REQUIRED.includes(k)) fail(where, `unknown front-matter field "${k}" (check the spelling)`);
    if (meta.slug && file !== `${meta.slug}.md`) fail(where, `file name must be ${meta.slug}.md`);
    if (meta.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(meta.slug)) fail(where, `slug "${meta.slug}" must be lowercase words joined by hyphens`);
    if (meta.updated && (!/^\d{4}-\d{2}-\d{2}$/.test(meta.updated) || isNaN(new Date(meta.updated)))) fail(where, `updated "${meta.updated}" must be YYYY-MM-DD`);
    let size = 0;
    if (meta.file) {
      const src = join(abs, "files", meta.file);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(meta.file)) fail(where, `file must be a plain file name such as HANDOFF.md`);
      else if (!existsSync(src)) fail(where, `file content/tools/files/${meta.file} doesn't exist`);
      else size = statSync(src).size;
    }
    tools.push({ meta, body, html: renderMarkdown(body), size, src: meta.file && join(abs, "files", meta.file) });
  }
  return tools.sort((a, b) => (a.meta.updated < b.meta.updated ? 1 : -1));
}
const toolUrl = (t) => `/tools/${t.meta.slug}/`;
const toolFileUrl = (t) => `${toolUrl(t)}${t.meta.file}`;
const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;
// Long file names such as MAC_ORGANIZER_HANDOFF.md may break after an underscore, never mid-word.
const fileTitle = (s) => esc(s).replace(/_/g, "_<wbr>");

/* ------------------------------------------------------------- page chrome */
// With podcast episodes, "Lab Notes" splits into Notes and Podcast (set in build()).
let NAV = [
  ["/notes/", "Lab Notes"],
  ["/tools/", "Tools"],
  ["/studio/", "Studio"],
  ["/work-with-me/", "Work with me"],
];

const POSTHOG = `<!-- PostHog (EU cloud) — cookieless: memory persistence, session recording off; no consent banner needed -->
<script>
!function(t,e){var o,n,p,r;e.__SV||(window.posthog && window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister identify reset get_distinct_id get_session_id set_config opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
posthog.init('${POSTHOG_KEY}', {
  api_host: 'https://eu.i.posthog.com',
  defaults: '2026-05-30',
  persistence: 'memory',
  disable_session_recording: true,
  person_profiles: 'identified_only'
})
</script>`;

// Conversion signals, the same on every page: e-mail clicks, outbound clicks
// (Borehole, the studio's brands, LinkedIn), and Lab Notes sign-ups.
const EVENTS = `<script>
  (function(){
    function cap(name, props){ if(window.posthog && posthog.capture) posthog.capture(name, props); }
    var page = location.pathname;
    document.addEventListener('click', function(e){
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      var dl = href.match(/^\/tools\/([a-z0-9-]+)\/[^\/]+\.md$/);
      if (dl) cap('handoff_download', {tool: dl[1].replace(/-handoff$/, ''), page:page});
      else if (href.indexOf('mailto:') === 0) cap('cta_click', {cta:'email', page:page});
      else if (/^https?:/.test(href) && a.host !== location.host) cap('outbound_click', {host:a.host.replace(/^www\\./,''), href:href, page:page});
    });
  })();
</script>`;

// The Lab Notes sign-up: posts to the Worker's /api/subscribe. Turnstile loads
// only when someone focuses the email field, so most page views never fetch it.
const SIGNUP_SCRIPT = () => `<script>
  (function(){
    document.querySelectorAll('[data-labnotes-reset]').forEach(function(b){
      b.addEventListener('click', function(){
        if (window.labnotes) labnotes(null);
        var i = document.getElementById('signup-email'); if (i) i.focus();
      });
    });
    var forms = document.querySelectorAll('form.signup-form');
    if (!forms.length) return;
    var CONSENT = ${JSON.stringify(consentText()).replace(/</g, "\\u003c")};
    var loading = null;
    function loadTurnstile(){
      if (loading) return loading;
      loading = new Promise(function(resolve, reject){
        window.__aeTurnstile = resolve;
        var s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__aeTurnstile';
        s.async = true; s.onerror = reject;
        document.head.appendChild(s);
      });
      return loading;
    }
    forms.forEach(function(f){
      var input = f.querySelector('input[type=email]'), button = f.querySelector('button');
      var box = f.querySelector('.signup-check'), status = f.parentNode.querySelector('.signup-status');
      var token = null, widget = null, waiting = [];
      function prepare(){
        return loadTurnstile().then(function(){
          if (widget !== null) return;
          widget = turnstile.render(box, {
            sitekey: '${TURNSTILE_SITE_KEY}', appearance: 'interaction-only', theme: 'dark',
            callback: function(t){ token = t; waiting.splice(0).forEach(function(w){ w(t); }); },
            'expired-callback': function(){ token = null; }
          });
        });
      }
      function fail(msg){ status.textContent = msg; button.disabled = false; if (widget !== null) { turnstile.reset(widget); token = null; } }
      input.addEventListener('focus', function(){ prepare().catch(function(){}); }, {once: true});
      f.addEventListener('submit', function(e){
        e.preventDefault();
        if (!input.value || !input.checkValidity()) { status.textContent = 'Please enter a valid email address.'; input.focus(); return; }
        button.disabled = true; status.textContent = 'Sending…';
        var got = prepare().then(function(){
          return token || new Promise(function(resolve, reject){ waiting.push(resolve); setTimeout(reject, 20000); });
        });
        got.then(function(t){
          return fetch('/api/subscribe', {method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({email: input.value, consent: f.getAttribute('data-consent') || CONSENT, turnstile: t})});
        }).then(function(r){ return r.json().then(function(b){ return {ok: r.ok, b: b}; }); })
        .then(function(x){
          if (!x.ok) return fail(x.b.error || 'Something went wrong. Please try again.');
          status.textContent = ''; button.disabled = false; f.reset();
          if (widget !== null) { turnstile.reset(widget); token = null; }
          if (window.labnotes) labnotes('pending');
          if (window.posthog && posthog.capture) posthog.capture('signup_submit', {page: location.pathname});
        }).catch(function(){ fail('Something went wrong. Please try again.'); });
      });
    });
  })();
</script>`;

// Remembers on this device that the visitor signed up, so the sign-up box says so instead of asking again.
// Holds only "subscribed" or "pending:<time>", never an email; set by the visitor's own sign-up or confirm
// click, cleared on unsubscribe. A user-requested interface setting, described on /privacy/.
// For testing, ?labnotes=1 (form), 2 (check your inbox) or 3 (on the list) sets it on any page, then the
// parameter is dropped from the address bar.
const LIST_STATE = `<script>
(function(){
  var q = /[?&]labnotes=([^&#]*)/.exec(location.search);
  if (q) {
    var want = { '1': '', form: '', '2': 'pending', pending: 'pending', '3': 'subscribed', subscribed: 'subscribed' }[decodeURIComponent(q[1])];
    try {
      if (want === 'pending') localStorage.setItem('labnotes', 'pending:' + Date.now());
      else if (want) localStorage.setItem('labnotes', want);
      else if (want === '') localStorage.removeItem('labnotes');
    } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]labnotes=[^&#]*/, '').replace(/^&/, '?') + location.hash); } catch (e) {}
  }
  try {
    var v = localStorage.getItem('labnotes'), s = null;
    if (v === 'subscribed') s = v;
    else if (v && v.indexOf('pending:') === 0 && Date.now() - Number(v.slice(8)) < 7 * 864e5) s = 'pending';
    else if (v) localStorage.removeItem('labnotes');
    if (s) document.documentElement.setAttribute('data-labnotes', s);
  } catch (e) {}
  window.labnotes = function(state){
    try {
      if (state) localStorage.setItem('labnotes', state === 'pending' ? 'pending:' + Date.now() : state);
      else localStorage.removeItem('labnotes');
    } catch (e) {}
    if (state) document.documentElement.setAttribute('data-labnotes', state);
    else document.documentElement.removeAttribute('data-labnotes');
  };
})();
</script>
`;
let CSS_VERSION = "1";
let KICKER = "";

// Link-preview tags. LinkedIn and X read these; the image's size and alt text help them render a large card.
function socialMeta({ title, desc, path, og = {} }) {
  const img = og.image || "/og.png";
  const [w, h] = img.startsWith("/") && existsSync(join(ROOT, img)) ? photoSize(img) : [1200, 630];
  const alt = og.imageAlt || `${AUTHOR}: Lab Notes`;
  return [
    `<meta property="og:site_name" content="${escAttr(AUTHOR)}">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta property="og:type" content="${og.type || "website"}">`,
    `<meta property="og:url" content="${SITE}${path}">`,
    `<meta property="og:title" content="${escAttr(og.title || title)}">`,
    `<meta property="og:description" content="${escAttr(desc)}">`,
    `<meta property="og:image" content="${absUrl(img)}">`,
    `<meta property="og:image:width" content="${w}">`,
    `<meta property="og:image:height" content="${h}">`,
    `<meta property="og:image:alt" content="${escAttr(alt)}">`,
    og.published ? `<meta property="article:published_time" content="${og.published}">` : "",
    og.published ? `<meta property="article:author" content="${SITE}/">` : "",
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escAttr(og.title || title)}">`,
    `<meta name="twitter:description" content="${escAttr(desc)}">`,
    `<meta name="twitter:image" content="${absUrl(img)}">`,
    `<meta name="twitter:image:alt" content="${escAttr(alt)}">`,
  ].filter(Boolean).join("\n");
}

const HEAD = ({ title, desc, path, og, current, extraHead = "" }) => {
  const home = current === "/";
  const name = home
    ? `<h1 class="name"><a href="/">${esc(AUTHOR)}</a></h1>`
    : `<p class="name"><a href="/">${esc(AUTHOR)}</a></p>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${escAttr(desc)}">
<meta name="author" content="${escAttr(AUTHOR)}">
<meta name="theme-color" content="#ECE1C8">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="canonical" href="${SITE}${path}">
${socialMeta({ title, desc, path, og })}
<link rel="alternate" type="application/rss+xml" title="${escAttr(AUTHOR)} — Lab Notes" href="${SITE}/feed.xml">
${extraHead}${LIST_STATE}${POSTHOG}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@600;800;900&family=Big+Shoulders+Stencil+Display:wght@800&family=Zilla+Slab:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css?v=${CSS_VERSION}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="mast${home ? "" : " mast--compact"}">
  <div class="wrap">
    <div class="mast-row">
      <div>
        <p class="kicker">${esc(KICKER)}</p>
        ${name}
      </div>
      <nav class="nav" aria-label="Site">
        <ul>
          ${NAV.map(([href, label]) => `<li><a href="${href}"${current === href ? ' aria-current="page"' : ""}><span class="tape">${label}</span></a></li>`).join("\n          ")}
        </ul>
      </nav>
    </div>
  </div>
</header>`;
};

const FOOT_HTML = () => `
<footer class="foot">
  <div class="wrap">
    <p>${esc(AUTHOR)} · Jerez, Spain</p>
    <ul>
      <li><a href="${LINKEDIN}">LinkedIn</a></li>
      <li><a href="/feed.xml">RSS</a></li>
      <li><a href="/privacy/">Privacy</a></li>
    </ul>
  </div>
</footer>
${EVENTS}
${SIGNUP_SCRIPT()}
</body>
</html>`;
let FOOT = ""; // set once the home page's copy is loaded (the sign-up script needs it)

// The Lab Notes sign-up block. The consent text the Worker records is the
// sign-up line plus the small print, exactly as shown.
let HOME = { meta: {} };
const SMALL_PRINT = "Double opt-in: I'll email you a link to confirm. Unsubscribe any time.";
const consentText = (line = HOME.meta.signup) => `${line} ${SMALL_PRINT}`;
function signup({ line = HOME.meta.signup, button = HOME.meta.button } = {}) {
  return `
    <section class="order" aria-label="Lab Notes by email">
      <span class="clip" aria-hidden="true"></span>
      <div class="order-new">
        <h2>${esc(HOME.meta.heading || HOME.meta.button)}</h2>
        <p>${inline(line)}</p>
        <form class="signup-form" action="/api/subscribe" method="post" novalidate data-consent="${escAttr(consentText(line))}">
          <label for="signup-email">Email address</label>
          <div class="field">
            <input id="signup-email" type="email" name="email" required autocomplete="email" placeholder="you@example.com">
            <button type="submit">${esc(button)}</button>
          </div>
          <div class="signup-check"></div>
        </form>
        <p class="signup-status" role="status" aria-live="polite"></p>
        <p class="fine">${esc(SMALL_PRINT)} <a href="/privacy/">Privacy</a>. <a href="/feed.xml">Prefer RSS?</a></p>
      </div>
      <div class="order-pending">
        <h2>Check your inbox</h2>
        <p>I've sent you a link to confirm. Click it and you're on the list. The link works for 7 days.</p>
        <p class="fine">Nothing there? Check your spam folder, or <button type="button" class="linkbtn" data-labnotes-reset>sign up again</button>.</p>
      </div>
      <div class="order-done">
        <h2>You're on the list</h2>
        <p>Each new Lab Note comes to your inbox. Every email has an unsubscribe link.</p>
        <p class="fine"><a href="/notes/">Read past notes</a>. Different address? <button type="button" class="linkbtn" data-labnotes-reset>Sign it up</button>.</p>
      </div>
    </section>`;
}

/* ------------------------------------------------------------ note emails
   Light and plain, with inline styles: email clients ignore stylesheets and
   many render dark backgrounds badly. The Worker fills {{UNSUBSCRIBE_URL}} and
   {{POSTAL_ADDRESS}} per send. */
// Workbench in email: ply ground, a paper sheet, label tape, ink and workshop yellow. Web fonts load in Apple Mail;
// Gmail and Outlook fall back to Arial Narrow / Georgia.
const MAIL = {
  ink: "#16140F", ink2: "#4A4232", ply: "#ECE1C8", paper: "#FFFDF6", yellow: "#F3C11B", edge: "#9F9987",
  display: "'Big Shoulders Display','Arial Narrow',Arial,sans-serif",
  body: "'Zilla Slab',Georgia,'Times New Roman',serif",
};
function emailBody(html) {
  const abs = (u) => (u.startsWith("/") ? SITE + u : u);
  const head = (size, mt) => `font-family:${MAIL.display};font-weight:800;text-transform:uppercase;font-size:${size}px;line-height:1.05;letter-spacing:.5px;margin:${mt}px 0 10px;color:${MAIL.ink}`;
  return html
    .replace(/(href|src)="([^"]*)"/g, (_, a, u) => `${a}="${abs(u)}"`)
    .replace(/<p>/g, `<p style="margin:0 0 18px">`)
    .replace(/<h2>/g, `<h2 style="${head(28, 30)}">`)
    .replace(/<h3>/g, `<h3 style="${head(22, 24)}">`)
    .replace(/<a href=/g, `<a style="color:${MAIL.ink};text-decoration:underline;text-decoration-color:${MAIL.yellow};text-decoration-thickness:2px" href=`)
    .replace(/<(ul|ol)>/g, `<$1 style="margin:0 0 18px;padding-left:22px">`)
    .replace(/<li>/g, `<li style="margin:0 0 8px">`)
    .replace(/<blockquote>/g, `<blockquote style="margin:0 0 18px;padding-left:16px;border-left:4px solid ${MAIL.yellow};font-style:italic;color:${MAIL.ink2}">`)
    .replace(/<img /g, `<img style="max-width:100%;height:auto" `)
    .replace(/<hr>/g, `<hr style="border:0;border-top:2px dashed ${MAIL.edge};margin:28px 0">`);
}
function noteEmailHtml(p) {
  const url = SITE + postUrl(p);
  const tape = (text, bg, fg) => `<span style="display:inline-block;background:${bg};color:${fg};padding:6px 10px 5px;font-family:${MAIL.display};font-weight:800;font-size:14px;line-height:1;letter-spacing:2px;text-transform:uppercase">${text}</span>`;
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(p.meta.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@800;900&family=Zilla+Slab:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${MAIL.ply}">
<div style="display:none;max-height:0;overflow:hidden">${esc(p.meta.description)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${MAIL.ply}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 0 12px"><a href="${SITE}/" style="text-decoration:none">${tape("Lab Notes", MAIL.yellow, MAIL.ink)}&nbsp;${tape("Andrew Edmond", MAIL.ink, MAIL.yellow)}</a></td></tr>
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${MAIL.paper};border:1px solid ${MAIL.edge}">
<tr><td style="padding:30px 32px 0">
<p style="font-family:${MAIL.display};font-weight:800;font-size:15px;letter-spacing:2px;text-transform:uppercase;color:${MAIL.ink2};margin:0 0 10px">${humanDate(p.meta.date)}</p>
<h1 style="font-family:${MAIL.display};font-weight:900;font-size:42px;line-height:.95;text-transform:uppercase;margin:0 0 24px;color:${MAIL.ink}">${esc(p.meta.title)}</h1>
</td></tr>
<tr><td style="padding:0 32px 26px"><a href="${url}${hasVideo(p) ? "#video" : ""}"><img src="${SITE}${p.meta.photo}" alt="${escAttr(p.meta.photoAlt)}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:1px solid ${MAIL.edge}"></a>${hasVideo(p) ? `
<p style="font-family:${MAIL.display};font-weight:800;font-size:17px;letter-spacing:1.5px;text-transform:uppercase;margin:12px 0 0"><a href="${url}#video" style="color:${MAIL.ink};text-decoration:underline;text-decoration-color:${MAIL.yellow};text-decoration-thickness:3px">&#9654; Watch the video on the site</a></p>` : ""}</td></tr>
<tr><td style="padding:0 32px;font-family:${MAIL.body};font-size:18px;line-height:1.62;color:${MAIL.ink}">
${emailBody(p.html)}
</td></tr>
<tr><td style="padding:8px 32px 32px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${MAIL.ink}"><a href="${url}" style="display:inline-block;padding:14px 20px 13px;font-family:${MAIL.display};font-weight:800;font-size:17px;line-height:1;letter-spacing:1.5px;text-transform:uppercase;color:${MAIL.yellow};text-decoration:none">Read it on the site &rarr;</a></td></tr></table>
${p.tool ? `<p style="font-family:${MAIL.body};font-size:16px;margin:16px 0 0"><a href="${SITE}${toolUrl(p.tool)}" style="color:${MAIL.ink};text-decoration:underline;text-decoration-color:${MAIL.yellow};text-decoration-thickness:2px">Download ${esc(p.tool.meta.title)}</a> (free, ${kb(p.tool.size)})</p>` : ""}
${p.meta.linkedin ? `<p style="font-family:${MAIL.body};font-size:16px;margin:16px 0 0"><a href="${escAttr(p.meta.linkedin)}" style="color:${MAIL.ink};text-decoration:underline;text-decoration-color:${MAIL.yellow};text-decoration-thickness:2px">Comment on LinkedIn</a></p>` : ""}
</td></tr>
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px"><tr><td style="padding:18px 4px;font-family:${MAIL.body};font-size:13px;line-height:1.6;color:${MAIL.ink2}">
You're getting this because you signed up for Lab Notes at <a href="${SITE}/" style="color:${MAIL.ink2}">andrewedmond.com</a>. <a href="{{UNSUBSCRIBE_URL}}" style="color:${MAIL.ink2}">Unsubscribe</a>.<br>{{POSTAL_ADDRESS}}
</td></tr></table>
</td></tr></table>
</body>
</html>
`;
}
function noteEmailText(p) {
  const abs = (u) => (u.startsWith("/") ? SITE + u : u);
  const body = p.body.replace(/\r\n/g, "\n").trim()
    .replace(/^!\[[^\]]*\]\([^)]*\)\s*$/gm, "")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `${t} (${abs(u)})`)
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2").replace(/`([^`]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n");
  return `LAB NOTES · ANDREW EDMOND

${p.meta.title}
${humanDate(p.meta.date)}
${hasVideo(p) ? `\nWatch the video: ${SITE}${postUrl(p)}#video\n` : ""}
${body}

Read it on the site: ${SITE}${postUrl(p)}
${p.tool ? `Download ${p.tool.meta.title}: ${SITE}${toolUrl(p.tool)}\n` : ""}${p.meta.linkedin ? `Comment on LinkedIn: ${p.meta.linkedin}\n` : ""}
--
You're getting this because you signed up for Lab Notes at andrewedmond.com.
Unsubscribe: {{UNSUBSCRIBE_URL}}
{{POSTAL_ADDRESS}}
`;
}

/* ------------------------------------------------------------------ pages */
// A photo's pixel size, read from the file so the page reserves the right shape before it loads. JPEG and PNG;
// anything else falls back to a share card's 1200×630.
function photoSize(path) {
  const b = readFileSync(join(ROOT, path));
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return [1200, 630];
}

// A pinned print: how every note photo is shown (natural shape, never cropped).
const print = (p, cls = "", caption = false) => {
  const [w, h] = photoSize(p.meta.photo);
  return `<figure class="print${cls}"><span class="pin l" aria-hidden="true"></span><span class="pin r" aria-hidden="true"></span><img src="${escAttr(p.meta.photo)}" width="${w}" height="${h}" alt="${escAttr(p.meta.photoAlt)}">${caption && p.meta.photoCaption ? `<figcaption>${esc(p.meta.photoCaption)}</figcaption>` : ""}</figure>`;
};
// A note's video, in the same pinned print. The photo is its poster, so the shape is reserved before anything loads,
// and nothing downloads until the reader presses play. Tall videos are kept to most of the screen's height.
const videoPrint = (p) => {
  const poster = p.meta.poster || p.meta.photo;
  const [w, h] = photoSize(poster);
  return `<figure class="print print--wide print--video" id="video" style="--ar:${(w / h).toFixed(4)}"><span class="pin l" aria-hidden="true"></span><span class="pin r" aria-hidden="true"></span><video controls playsinline preload="none" poster="${escAttr(poster)}" width="${w}" height="${h}" aria-label="Video: ${escAttr(p.meta.title)}"><source src="${escAttr(p.meta.video)}" type="video/mp4"><a href="${escAttr(p.meta.video)}">Download the video</a></video>${p.meta.photoCaption ? `<figcaption>${esc(p.meta.photoCaption)}</figcaption>` : ""}</figure>`;
};
// A note's YouTube video: the episode player (the photo with a play button; VIDEO_SCRIPT loads YouTube on press).
const youtubePrint = (p) => {
  const img = p.meta.poster || p.meta.photo;
  const [w, h] = photoSize(img);
  return `<div class="video${p.meta.poster ? " video--shaped" : ""}" id="video"${p.meta.poster ? ` style="--ar:${(w / h).toFixed(4)}"` : ""} data-yt="${escAttr(p.youtube)}" data-title="${escAttr(p.meta.title)}">
      <a class="video-play" href="${ytWatch(p.youtube)}" aria-label="Play the video: ${escAttr(p.meta.title)}"><img src="${escAttr(img)}" width="${w}" height="${h}" alt="${p.meta.poster ? "" : escAttr(p.meta.photoAlt)}"><span class="video-btn" aria-hidden="true">▶ Play</span></a>
    </div>
    <p class="video-note">Plays from YouTube in privacy-enhanced mode. Nothing loads from YouTube until you press play. <a href="/privacy/">Privacy</a>.</p>`;
};
const hasVideo = (p) => Boolean(p.meta.video || p.youtube);
const dateTag = (p) => `<time datetime="${p.meta.date}">${humanDate(p.meta.date)}</time>`;

function notePage(p, list) {
  const i = list.indexOf(p);
  const older = list[i + 1];
  const newer = list[i - 1];
  const nav = [
    older ? `<a class="prevnext-item" href="${postUrl(older)}"><span class="tape">← Earlier</span><span class="prevnext-title">${esc(older.meta.title)}</span></a>` : "",
    newer ? `<a class="prevnext-item next" href="${postUrl(newer)}"><span class="tape">Next →</span><span class="prevnext-title">${esc(newer.meta.title)}</span></a>` : "",
  ].join("\n      ");

  return HEAD({
    title: `${p.meta.title} — ${AUTHOR}`,
    desc: p.meta.description,
    path: postUrl(p),
    og: { type: "article", title: p.meta.title, image: p.meta.shareImage || p.meta.photo, imageAlt: p.meta.photoAlt, published: p.meta.date },
    current: "/notes/",
    extraHead: ldJson({
      "@type": "BlogPosting",
      headline: p.meta.title,
      description: p.meta.description,
      url: SITE + postUrl(p),
      mainEntityOfPage: SITE + postUrl(p),
      datePublished: p.meta.date,
      dateModified: p.meta.date,
      image: absUrl(p.meta.shareImage || p.meta.photo),
      author: PERSON_REF,
      publisher: PERSON_REF,
      isPartOf: { "@type": "Blog", name: "Lab Notes", url: SITE + "/notes/" },
      ...(p.meta.video ? { video: {
        "@type": "VideoObject",
        name: p.meta.title,
        description: p.meta.description,
        thumbnailUrl: absUrl(p.meta.photo),
        uploadDate: `${p.meta.date}T12:00:00Z`,
        contentUrl: SITE + p.meta.video,
        author: PERSON_REF,
      } } : {}),
      ...(p.youtube ? { video: {
        "@type": "VideoObject",
        name: p.meta.title,
        description: p.meta.description,
        thumbnailUrl: absUrl(p.meta.poster || p.meta.photo),
        uploadDate: `${p.meta.date}T12:00:00Z`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${p.youtube}`,
        url: ytWatch(p.youtube),
        author: PERSON_REF,
      } } : {}),
    }),
  }) + `
<main id="main">
  <article class="wrap reading">
    <header class="note-head">
      <p class="back"><a href="/notes/">← All Lab Notes</a></p>
      <p class="note-date"><span class="tape">Lab Note</span> ${dateTag(p)}</p>
      <h1>${esc(p.meta.title)}</h1>
      ${p.meta.dek ? `<p class="dek">${inline(p.meta.dek)}</p>` : ""}
    </header>
    ${p.meta.video ? videoPrint(p) : p.youtube ? youtubePrint(p) : print(p, " print--wide", true)}
    <div class="prose">
${p.html}
    </div>
    ${noteSignup()}
    ${p.tool ? `<section class="kit kit--solo" aria-label="Free download">${toolCard(p.tool)}
    </section>` : ""}
    ${p.meta.linkedin ? `<p class="li-comment"><a class="btn" href="${escAttr(p.meta.linkedin)}">Comment on LinkedIn →</a></p>` : ""}
    ${older || newer ? `<nav class="prevnext" aria-label="More Lab Notes">
      ${nav}
    </nav>` : ""}
  </article>
</main>` + (p.meta.video ? FOOT.replace("</body>", `${NOTE_VIDEO_SCRIPT}\n</body>`)
    : p.youtube ? FOOT.replace("</body>", `${VIDEO_SCRIPT.replace("'podcast_play'", "'note_video_play'")}\n</body>`) : FOOT);
}
// Counts a note video's first play per page view (PostHog, cookieless like the rest of the site).
const NOTE_VIDEO_SCRIPT = `<script>
document.querySelector('#video video')?.addEventListener('play', () => {
  if (window.posthog && posthog.capture) posthog.capture('note_video_play', {page: location.pathname});
}, {once: true});
</script>`;

// On a note page the sign-up comes first, straight after the note. The download card and the LinkedIn button follow.
const noteSignup = (opts) => `
    <div class="note-signup">
      ${signup(opts)}
    </div>`;

/* ---- podcast pages ---- */
// The video waits behind the episode photo: nothing loads from YouTube until the visitor presses play. Chapter
// links start it at their time; without JavaScript, both open the video on YouTube.
const VIDEO_SCRIPT = `<script>
  (function(){
    var box = document.querySelector('.video[data-yt]'); if (!box) return;
    var id = box.getAttribute('data-yt'), title = box.getAttribute('data-title');
    function play(t){
      var f = box.querySelector('iframe');
      if (!f) {
        f = document.createElement('iframe');
        f.title = title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        box.innerHTML = ''; box.appendChild(f); box.classList.add('is-playing');
      }
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0' + (t ? '&start=' + t : '');
      if (window.posthog && posthog.capture) posthog.capture('podcast_play', {page: location.pathname, start: t || 0});
    }
    box.addEventListener('click', function(e){ if (e.target.closest('.video-play')) { e.preventDefault(); play(0); } });
    document.addEventListener('click', function(e){
      var a = e.target.closest && e.target.closest('a[data-t]'); if (!a) return;
      e.preventDefault(); play(+a.getAttribute('data-t')); box.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  })();
</script>`;

function episodePage(e, list) {
  const i = list.indexOf(e);
  const older = list[i + 1];
  const newer = list[i - 1];
  const nav = [
    older ? `<a class="prevnext-item" href="${epUrl(older)}"><span class="tape">← Earlier</span><span class="prevnext-title">${esc(older.meta.title)}</span></a>` : "",
    newer ? `<a class="prevnext-item next" href="${epUrl(newer)}"><span class="tape">Next →</span><span class="prevnext-title">${esc(newer.meta.title)}</span></a>` : "",
  ].join("\n      ");
  const [w, h] = photoSize(e.meta.photo);
  const ends = e.chapters.map((c, k) => e.chapters[k + 1]?.t ?? (e.meta.duration ? toSeconds(e.meta.duration) : undefined));
  const video = {
    "@type": "VideoObject",
    name: e.meta.title,
    description: e.meta.description,
    thumbnailUrl: absUrl(e.meta.photo),
    // Google needs a time and timezone. Midday UTC keeps the same calendar day from the US to Asia.
    uploadDate: `${e.meta.date}T12:00:00Z`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${e.youtube}`,
    url: SITE + epUrl(e),
    ...(e.meta.duration ? { duration: isoDuration(e.meta.duration) } : {}),
    author: PERSON_REF,
    ...(e.chapters.length && !e.full ? { hasPart: e.chapters.map((c, k) => ({
      "@type": "Clip", name: c.title, startOffset: c.t, ...(ends[k] !== undefined ? { endOffset: ends[k] } : {}), url: ytWatch(e.youtube, c.t),
    })) } : {}),
  };
  return HEAD({
    title: `${e.meta.title} — Lab Notes Podcast — ${AUTHOR}`,
    desc: e.meta.description,
    path: epUrl(e),
    og: { type: "article", title: e.meta.title, image: e.meta.shareImage || e.meta.photo, imageAlt: e.meta.photoAlt, published: e.meta.date },
    current: "/podcast/",
    extraHead: ldJson(video),
  }) + `
<main id="main">
  <article class="wrap reading episode">
    <header class="note-head">
      <p class="back"><a href="/podcast/">← All episodes</a></p>
      <p class="note-date"><span class="tape">Episode ${esc(e.meta.episode)}</span> ${dateTag(e)}${e.meta.duration ? ` · ${esc(e.meta.duration)}` : ""}</p>
      <h1>${esc(e.meta.title)}</h1>
      <p class="guest">With <strong>${esc(e.meta.guest)}</strong>${e.meta.guestRole ? `, ${inline(e.meta.guestRole)}` : ""}</p>
      <p class="dek">${inline(e.meta.description)}</p>
    </header>
    <div class="video" data-yt="${escAttr(e.youtube)}" data-title="${escAttr(e.meta.title)}">
      <a class="video-play" href="${ytWatch(e.youtube)}" aria-label="Play the episode: ${escAttr(e.meta.title)}"><img src="${escAttr(e.meta.photo)}" width="${w}" height="${h}" alt="${escAttr(e.meta.photoAlt)}"><span class="video-btn" aria-hidden="true">▶ Play</span></a>
    </div>
    <p class="video-note">Plays from YouTube in privacy-enhanced mode. Nothing loads from YouTube until you press play. <a href="/privacy/">Privacy</a>.</p>
    ${noteSignup(NEXT_BOX)}
    <div class="prose">
      <h2>In this episode</h2>
${e.summary}${e.chapters.length ? `
      <h2>${e.full ? "Chapters of the full episode" : "Chapters"}</h2>
      <ol class="chapters">${e.chapters.map((c) => `
        <li><a href="${ytWatch(e.full || e.youtube, c.t)}"${e.full ? "" : ` data-t="${c.t}"`}><span class="ts">${esc(c.label)}</span> ${inline(c.title)}</a></li>`).join("")}
      </ol>` : ""}${e.links ? `
      <h2>Find ${esc(e.meta.guest)}</h2>
${e.links}` : ""}${e.shorts ? `
      <h2>Shorts</h2>
${e.shorts}` : ""}${e.transcript ? `
      <h2 id="transcript">${e.full ? "Transcript of the full episode" : "Transcript"}</h2>
      <details class="transcript">
        <summary>Read the full transcript</summary>
${e.transcript}
      </details>` : ""}
    </div>
    ${e.meta.linkedin ? `<p class="li-comment"><a class="btn" href="${escAttr(e.meta.linkedin)}">Comment on LinkedIn →</a></p>` : ""}
    ${older || newer ? `<nav class="prevnext" aria-label="More episodes">
      ${nav}
    </nav>` : ""}
  </article>
</main>` + FOOT.replace("</body>", `${VIDEO_SCRIPT}\n</body>`);
}

function episodeList(list) {
  return list.map((e) => `
    <li class="log-item">
      <a class="log-thumb" href="${epUrl(e)}" tabindex="-1" aria-hidden="true">${print(e, " print--thumb")}</a>
      <div>
        <p class="note-date"><span class="tape">Episode ${esc(e.meta.episode)}</span> ${dateTag(e)}</p>
        <h2><a href="${epUrl(e)}">${esc(e.meta.title)}</a></h2>
        <p class="log-desc">With ${esc(e.meta.guest)}. ${inline(e.meta.description)}</p>
        <a class="plain" href="${epUrl(e)}">Watch the episode →</a>
      </div>
    </li>`).join("");
}

// A tool's download card. On a tool page it sits beside the sign-up, never gating the download.
function toolCard(t, { about = true, headingTag = "h2" } = {}) {
  return `
      <div class="kit-file">
        <p class="kit-kind"><span class="tape">Free download</span></p>
        <${headingTag} class="kit-title">${about ? `<a href="${toolUrl(t)}">${fileTitle(t.meta.title)}</a>` : fileTitle(t.meta.title)}</${headingTag}>
        <p>${inline(t.meta.description)}</p>
        <p class="kit-actions"><a class="btn" href="${toolFileUrl(t)}" download>Download ${esc(t.meta.file)} ↓</a>${about ? ` <a class="plain" href="${toolUrl(t)}">About it →</a>` : ""}</p>
        <p class="fine">Plain text, ${kb(t.size)}. Updated ${humanDate(t.meta.updated)}.</p>
      </div>`;
}
const kit = (t, opts) => `
    <section class="kit" aria-label="Download and Lab Notes by email">${toolCard(t, opts)}
      ${signup()}
    </section>`;

function toolPage(t, notes) {
  const from = notes.filter((n) => n.meta.tool === t.meta.slug);
  return HEAD({
    title: `${t.meta.title} — Tools — ${AUTHOR}`,
    desc: t.meta.description,
    path: toolUrl(t),
    current: "/tools/",
    extraHead: ldJson({
      "@type": "CreativeWork",
      name: t.meta.title,
      description: t.meta.description,
      url: SITE + toolUrl(t),
      encodingFormat: "text/markdown",
      dateModified: t.meta.updated,
      isAccessibleForFree: true,
      author: PERSON_REF,
      ...(from.length ? { isBasedOn: SITE + postUrl(from[0]) } : {}),
    }),
  }) + `
<main id="main">
  <article class="wrap reading">
    <header class="note-head">
      <p class="back"><a href="/tools/">← All tools</a></p>
      <p class="note-date"><span class="tape">Tool</span> Updated <time datetime="${t.meta.updated}">${humanDate(t.meta.updated)}</time></p>
      <h1 class="tool-h1">${fileTitle(t.meta.title)}</h1>
      <p class="dek">${inline(t.meta.description)}</p>
    </header>
    ${kit(t, { about: false })}
    ${t.html.trim() ? `<div class="prose kit-howto">
${t.html}
    </div>` : ""}
    ${from.length ? `<p class="kit-from">From the Lab Note ${from.map((n) => `<a href="${postUrl(n)}">${esc(n.meta.title)}</a>`).join(", ")}.</p>` : ""}
  </article>
</main>` + FOOT;
}

function postList(list) {
  return list.map((p) => `
    <li class="log-item">
      <a class="log-thumb" href="${postUrl(p)}" tabindex="-1" aria-hidden="true">${print(p, " print--thumb")}</a>
      <div>
        <p class="note-date">${dateTag(p)}</p>
        <h2><a href="${postUrl(p)}">${esc(p.meta.title)}</a></h2>
        <p class="log-desc">${esc(p.meta.description)}</p>
        <a class="plain" href="${postUrl(p)}">Read the note →</a>
      </div>
    </li>`).join("");
}

// The studio's brands as shipping tags on a pegboard; the first (the studio itself) is the big yellow parent tag.
function pegboard(brands, intro, headingTag = "h2") {
  const tags = brands.map((b) => `
        <li class="tag">
          <svg viewBox="0 0 80 58" aria-hidden="true"><path d="M40 4 L28 42 M40 4 L52 42" stroke="#2A2620" stroke-width="2" fill="none"/></svg>
          <div class="tag-in"><div class="card"><span class="hole" aria-hidden="true"></span>
            <h3>${esc(b.name)}</h3>
            <p>${inline(b.line)}</p>
            <a href="${escAttr(b.url)}">${esc(b.host)}</a>
          </div></div>
        </li>`).join("");
  return `
    <div class="board">
      <div class="board-head">
        <${headingTag} id="studio-h" class="tape">The studio</${headingTag}>
        ${intro ? `<p class="board-intro">${inline(intro)}</p>` : ""}
      </div>
      <ul class="tags">${tags}
      </ul>
    </div>`;
}

// The home page's newest notes, side by side, then one big way into the archive. With podcast episodes, the rule
// (Andrew, 4 Dec 2026) is one written note and one episode: the latest written note (never an episode announcement)
// beside the latest episode, each with its own way in.
const homeCard = (item, url, tag) => `
      <article class="note-card">
        <a class="note-print" href="${url}" tabindex="-1" aria-hidden="true">${print(item)}</a>
        <p class="note-date">${tag}${dateTag(item)}</p>
        <h3><a href="${url}">${esc(item.meta.title)}</a></h3>
        <p class="note-desc">${esc(item.meta.description)}</p>
      </article>`;
function latestNotes(list, episode) {
  const cards = episode
    ? homeCard(list[0], postUrl(list[0]), `<span class="tape">Lab Note</span> `) +
      homeCard(episode, epUrl(episode), `<span class="tape">Podcast · Episode ${esc(episode.meta.episode)}</span> `)
    : list.map((p) => homeCard(p, postUrl(p), "")).join("");
  return `
    <div class="note-cards">${cards}
    </div>
    <p class="see-all"><a class="btn btn--big" href="/notes/">See all Lab Notes →</a>${episode ? ` <a class="btn btn--big" href="/podcast/">See all episodes →</a>` : ""}</p>`;
}

// Inner pages open with a label-tape title on a shelf.
const shelfTitle = (title, id = "") => `<div class="shelf"><h1${id ? ` id="${id}"` : ""} class="tape tape--lg">${esc(title)}</h1></div>`;
const drawers = (WWM, withIds) => `
    <div class="drawers">
      <section class="drawer"${withIds ? ' id="diligence"' : ""}>
        <div class="holder"><h3>${esc(WWM.meta.diligenceTitle)}</h3></div>
        <p>${inline(WWM.meta.diligence)}</p>
        <a href="${escAttr(BOREHOLE_HIRE)}">${esc(WWM.meta.diligenceCta)} →</a>
      </section>
      <section class="drawer"${withIds ? ' id="advisory"' : ""}>
        <div class="holder"><h3>${esc(WWM.meta.advisoryTitle)}</h3></div>
        <p>${inline(WWM.meta.advisory)}</p>
        <a href="mailto:${escAttr(WWM.meta.email)}">${esc(WWM.meta.email)}</a>
      </section>
    </div>`;

/* --------------------------------------------------------------- link check */
function checkLinks() {
  const html = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith(".html")) html.push(p);
    }
  };
  walk(OUT);
  for (const file of html) {
    const src = readFileSync(file, "utf8");
    for (const [, url] of src.matchAll(/\s(?:href|src)="(\/(?!\/)[^"]*)"/g)) {
      const path = decodeURI(url.split(/[?#]/)[0]);
      const target = join(OUT, path);
      const ok = path.endsWith("/") ? existsSync(join(target, "index.html")) : existsSync(target);
      if (!ok) fail(relative(OUT, file), `broken internal link ${url}`);
    }
  }
}

/* ------------------------------------------------------------------- build */
function build() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const s of STATIC) {
    if (existsSync(join(ROOT, s))) cpSync(join(ROOT, s), join(OUT, s), { recursive: true });
    else if (!s.endsWith("/assets")) fail(s, "static file missing"); // asset folders may be empty
  }
  // Video sizes for the Worker's byte ranges (worker/range.js): the asset server doesn't say how big a file is.
  const videoDir = join(ROOT, "notes/assets");
  const sizes = Object.fromEntries((existsSync(videoDir) ? readdirSync(videoDir) : []).filter((f) => f.endsWith(".mp4"))
    .map((f) => [`/notes/assets/${f}`, statSync(join(videoDir, f)).size]));
  mkdirSync(join(OUT, "_media"), { recursive: true });
  writeFileSync(join(OUT, "_media/sizes.json"), JSON.stringify(sizes) + "\n");
  CSS_VERSION = createHash("sha256").update(readFileSync(join(ROOT, "assets/site.css"))).digest("hex").slice(0, 10);

  HOME = loadPage("home", ["kicker", "intro", "signup", "button", "description"]);
  const WWM = loadPage("work-with-me", ["diligenceTitle", "diligence", "diligenceCta", "advisoryTitle", "advisory", "email", "description"]);
  const STUDIO = loadPage("studio", ["description"]);
  const PRIVACY = loadPage("privacy", ["description"]);
  const brands = parseBrands(STUDIO.body, "content/pages/studio.md");
  KICKER = HOME.meta.kicker || "";

  const notes = loadNotes("notes/_posts");
  if (!notes.length) fail("notes/_posts", "the site needs at least one Lab Note");
  const TOOLS = loadPage("tools", ["intro", "description"]);
  const tools = loadTools("content/tools");
  for (const n of notes) {
    if (!n.meta.tool) continue;
    n.tool = tools.find((t) => t.meta.slug === n.meta.tool);
    if (!n.tool) fail(`notes/_posts/${n.file}`, `tool "${n.meta.tool}" isn't in content/tools/`);
  }
  const episodes = loadEpisodes("podcast/_episodes");
  for (const n of notes) {
    if (n.meta.podcast && !episodes.some((e) => e.meta.slug === n.meta.podcast)) fail(`notes/_posts/${n.file}`, `podcast "${n.meta.podcast}" isn't an episode slug in podcast/_episodes/`);
  }
  // The podcast section exists once it has an episode: until then, no /podcast/ page and no nav link.
  const PODCAST = episodes.length ? loadPage("podcast", ["intro", "description"]) : null;
  if (episodes.length) NAV = [["/notes/", "Notes"], ["/podcast/", "Podcast"], ...NAV.slice(1)];
  // Home page rule: one written note beside one episode. Announcement notes (with podcast:) don't count as written.
  const written = notes.filter((n) => !n.meta.podcast);
  if (episodes.length && !written.length) fail("notes/_posts", "the home page needs a written Lab Note (one without podcast:) to show beside the latest episode");
  NEXT_BOX = nextNoteBox(notes);
  FOOT = FOOT_HTML();

  if (errors.length) return report(); // don't render half-valid content

  /* ---- articles ---- */
  for (const p of notes) write(`notes/${p.meta.slug}/index.html`, notePage(p, notes));

  /* ---- podcast ---- */
  for (const e of episodes) write(`podcast/${e.meta.slug}/index.html`, episodePage(e, episodes));
  if (episodes.length) write("podcast/index.html", HEAD({
    title: `Podcast — Lab Notes — ${AUTHOR}`,
    desc: PODCAST.meta.description,
    path: "/podcast/",
    current: "/podcast/",
  }) + `
<main id="main">
  <section class="wrap page" aria-labelledby="podcast-h">
    ${shelfTitle("Podcast", "podcast-h")}
    <p class="page-intro">${inline(PODCAST.meta.intro)}</p>
    <ul class="log">${episodeList(episodes)}
    </ul>
    ${signup()}
  </section>
</main>` + FOOT);

  /* ---- tools ---- */
  for (const t of tools) {
    write(`tools/${t.meta.slug}/index.html`, toolPage(t, notes));
    cpSync(t.src, join(OUT, "tools", t.meta.slug, t.meta.file));
  }
  write("tools/index.html", HEAD({
    title: `Tools — ${AUTHOR}`,
    desc: TOOLS.meta.description,
    path: "/tools/",
    current: "/tools/",
  }) + `
<main id="main">
  <section class="wrap page" aria-labelledby="tools-h">
    ${shelfTitle("Tools", "tools-h")}
    <p class="page-intro">${inline(TOOLS.meta.intro)}</p>
    ${tools.length ? `<div class="kit-list">${tools.map((t) => toolCard(t)).join("")}
    </div>` : `<p class="page-intro">The first one is on its way.</p>`}
    ${signup()}
  </section>
</main>` + FOOT);

  /* ---- home ---- */
  const anchorScript = `<script>(function(){var m=${JSON.stringify(OLD_HOME_ANCHORS)};var h=location.hash.slice(1);if(m.hasOwnProperty(h))location.replace(m[h]);})();</script>\n`;
  write("index.html", HEAD({
    title: `${AUTHOR} — Lab Notes`,
    desc: HOME.meta.description,
    path: "/",
    current: "/",
    extraHead: anchorScript + ldJson({ "@graph": [PERSON, { "@type": "WebSite", name: AUTHOR, url: SITE + "/", author: PERSON_REF }] }),
  }) + `
<main id="main">
  <section class="wrap bench" aria-label="Introduction">
    <p class="lede">${inline(HOME.meta.intro)}</p>
    ${signup()}
  </section>
  <section class="wrap latest" aria-labelledby="latest-h">
    <div class="shelf"><h2 id="latest-h" class="tape">${episodes.length ? "Latest" : "Latest notes"}</h2></div>
    ${latestNotes(episodes.length ? written.slice(0, 1) : notes.slice(0, 2), episodes[0])}
  </section>
  <section class="wrap studio" aria-labelledby="studio-h">
    ${pegboard(brands, STUDIO.meta.intro)}
  </section>
  <section class="wrap work" aria-labelledby="work-h">
    <div class="shelf"><h2 id="work-h" class="tape">Work with me</h2></div>
    ${drawers(WWM, false)}
  </section>
</main>` + FOOT);

  /* ---- notes index ---- */
  write("notes/index.html", HEAD({
    title: `Lab Notes — ${AUTHOR}`,
    desc: HOME.meta.signup,
    path: "/notes/",
    current: "/notes/",
  }) + `
<main id="main">
  <section class="wrap page" aria-labelledby="notes-h">
    ${shelfTitle("Lab Notes", "notes-h")}
    <p class="page-intro">${inline(HOME.meta.signup)} <a href="/feed.xml">RSS →</a></p>
    <ul class="log">${postList(notes)}
    </ul>
    ${signup()}
  </section>
</main>` + FOOT);

  /* ---- studio ---- */
  write("studio/index.html", HEAD({
    title: `Studio — ${AUTHOR}`,
    desc: STUDIO.meta.description,
    path: "/studio/",
    current: "/studio/",
  }) + `
<main id="main">
  <section class="wrap page studio" aria-labelledby="studio-h">
    ${pegboard(brands, STUDIO.meta.intro, "h1")}
  </section>
</main>` + FOOT);

  /* ---- work with me ---- */
  write("work-with-me/index.html", HEAD({
    title: `Work with me — ${AUTHOR}`,
    desc: WWM.meta.description,
    path: "/work-with-me/",
    current: "/work-with-me/",
  }) + `
<main id="main">
  <section class="wrap page work" aria-labelledby="work-h">
    ${shelfTitle("Work with me", "work-h")}
    ${drawers(WWM, true)}
  </section>
</main>` + FOOT);

  /* ---- privacy ---- */
  write("privacy/index.html", HEAD({
    title: `Privacy — ${AUTHOR}`,
    desc: PRIVACY.meta.description,
    path: "/privacy/",
  }) + `
<main id="main">
  <article class="wrap page reading">
    ${shelfTitle("Privacy")}
    <div class="prose">
${renderMarkdown(PRIVACY.body)}
    </div>
  </article>
</main>` + FOOT);

  /* ---- confirm + unsubscribe (linked from emails; not indexed) ---- */
  const actionPage = (path, eyebrow, title, intro, script) => write(`${path.slice(1)}index.html`, HEAD({
    title: `${title} — ${AUTHOR}`,
    desc: title,
    path,
  }).replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n<link rel="canonical"') + `
<main id="main">
  <section class="wrap page">
    <div class="shelf"><p class="tape">${eyebrow}</p></div>
    <h1 class="big">${title}</h1>
    <p id="action-status" class="page-intro" role="status" aria-live="polite">${intro}</p>
  </section>
</main>
<script>
  (function(){
    var t = new URLSearchParams(location.search).get('t') || '';
    var status = document.getElementById('action-status');
    function post(path){
      return fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({t: t})})
        .then(function(r){ return r.json().then(function(b){ return {ok: r.ok, b: b}; }); });
    }
    ${script}
  })();
</script>` + FOOT);

  actionPage("/confirm/", "Lab Notes", "Confirming…", "One moment.", `
    post('/api/confirm').then(function(x){
      if (x.ok && window.labnotes) labnotes('subscribed');
      document.querySelector('h1').textContent = x.ok ? 'You’re subscribed.' : 'That didn’t work.';
      status.textContent = x.ok ? 'Each new Lab Note will come to your inbox. Every email has an unsubscribe link.' : (x.b.error || 'Please try again.');
    }).catch(function(){ status.textContent = 'Something went wrong. Please try the link again.'; });`);

  actionPage("/unsubscribe/", "Lab Notes", "Unsubscribe", "Stop getting Lab Notes by email? <button type=\"button\" id=\"unsub\" class=\"btn\">Unsubscribe</button>", `
    document.getElementById('unsub').addEventListener('click', function(){
      status.textContent = 'One moment.';
      post('/api/unsubscribe').then(function(x){
        if (x.ok && window.labnotes) labnotes(null);
        document.querySelector('h1').textContent = x.ok ? 'You’re unsubscribed.' : 'That didn’t work.';
        status.textContent = x.ok ? 'You won’t get Lab Notes by email any more. They stay here on the site.' : (x.b.error || 'Please try again.');
      }).catch(function(){ status.textContent = 'Something went wrong. Please try again.'; });
    });`);

  /* ---- each note's email, read by the Worker when a send runs (never served publicly) ---- */
  for (const p of notes) {
    write(`_email/${p.meta.slug}.html`, noteEmailHtml(p));
    write(`_email/${p.meta.slug}.txt`, noteEmailText(p));
    write(`_email/${p.meta.slug}.json`, JSON.stringify({ subject: p.meta.title }) + "\n");
  }

  /* ---- 404 ---- */
  write("404.html", HEAD({
    title: `Not found — ${AUTHOR}`,
    desc: "This page doesn't exist.",
    path: "/404.html",
  }).replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n<link rel="canonical"') + `
<main id="main">
  <section class="wrap page">
    <div class="shelf"><p class="tape">Not found</p></div>
    <h1 class="big">Nothing here.</h1>
    <p class="page-intro">The old blog has been retired. New writing is in <a href="/notes/">Lab Notes</a>, or start at <a href="/">the home page</a>.</p>
  </section>
</main>` + FOOT);


  /* ---- RSS: Lab Notes, newest first ---- */
  const feedItems = notes.map((p) => {
    const url = SITE + postUrl(p);
    return `    <item>
      <title>${esc(p.meta.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${rfc822(p.meta.date)}</pubDate>
      <description>${esc(p.meta.description)}</description>
    </item>`;
  }).join("\n");
  write("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(AUTHOR)} — Lab Notes</title>
    <link>${SITE}/</link>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>${esc(HOME.meta.signup)}</description>
    <language>en</language>
    <lastBuildDate>${rfc822(notes[0].meta.date)}</lastBuildDate>
${feedItems}
  </channel>
</rss>
`);

  /* ---- llms.txt: the site in brief, for AI search tools ---- */
  write("llms.txt", `# ${AUTHOR}

> ${HOME.meta.description}

Lab Notes: a weekly note about what Andrew built, what broke, and what it taught him. Every note: ${SITE}/notes/ (RSS: ${SITE}/feed.xml).

## Lab Notes

${notes.map((n) => `- [${n.meta.title}](${SITE}${postUrl(n)}) (${n.meta.date}): ${n.meta.description}`).join("\n")}

${episodes.length ? `## Podcast

${episodes.map((e) => `- [Episode ${e.meta.episode}: ${e.meta.title}](${SITE}${epUrl(e)}) (${e.meta.date}), with ${e.meta.guest}: ${e.meta.description}`).join("\n")}

` : ""}## Tools

${tools.map((t) => `- [${t.meta.title}](${SITE}${toolUrl(t)}): ${t.meta.description} Raw file: ${SITE}${toolFileUrl(t)}`).join("\n")}

## Pages

- [Studio](${SITE}/studio/): ${STUDIO.meta.description}
- [Work with me](${SITE}/work-with-me/): ${WWM.meta.description}
- [Privacy](${SITE}/privacy/)
`);
  write(`${INDEXNOW_KEY}.txt`, INDEXNOW_KEY);

  /* ---- sitemap + robots ---- */
  // <lastmod> only where the content carries a real date; a guessed date is worse than none.
  const newestNote = notes[0]?.meta.date;
  const newestTool = tools[0]?.meta.updated;
  const newestEp = episodes[0]?.meta.date;
  const newest = [newestNote, newestEp].filter(Boolean).sort().pop();
  const pages = [
    ["/", newest], ["/notes/", newestNote], ...(episodes.length ? [["/podcast/", newestEp]] : []), ["/tools/", newestTool],
    ["/studio/"], ["/work-with-me/"], ["/privacy/"],
    ...notes.map((n) => [postUrl(n), n.meta.date]),
    ...episodes.map((e) => [epUrl(e), e.meta.date]),
    ...tools.map((t) => [toolUrl(t), t.meta.updated]),
  ];
  write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, d]) => `  <url><loc>${SITE}${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`);
  write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

  checkLinks();
  report(notes.length);
}

function report(nNotes) {
  for (const w of warnings) console.warn(`warning  ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`error    ${e}`);
    console.error(`\nBuild failed: ${errors.length} error(s). Nothing was published.`);
    process.exit(1);
  }
  console.log(`Built ${nNotes} Lab Notes → _site/`);
}

build();
