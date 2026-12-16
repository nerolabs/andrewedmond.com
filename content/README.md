# Content: Lab Notes and page copy

MFL Marketing writes the content of andrewedmond.com. The build owns the code, layout and design. This file is the contract between the two.

## What MFL Marketing may change

| Path | What it holds |
|---|---|
| `notes/_posts/YYYY-MM-DD-<slug>.md` | One Lab Note |
| `notes/assets/<slug>.jpg` | That note's photo |
| `content/pages/home.md` | Home page copy |
| `content/pages/work-with-me.md` | Work with me copy |
| `content/pages/studio.md` | The studio's brands |
| `content/pages/privacy.md` | The privacy notice |
| `content/pages/tools.md` | The Tools page's intro |
| `content/tools/<slug>.md` | One tool's page |
| `content/tools/files/<file>` | That tool's download, served as-is |

Everything else (layout, CSS, `build.mjs`, redirects, the workflow) belongs to the build. Send a change there as a request, not a commit. The build check rejects a `note/*` or `copy/*` branch that touches any other path.

## Publish a Lab Note

1. Add the photo at `notes/assets/<slug>.jpg`: JPEG, about 1600 px on the long side, under 400 KB.
2. Add the note at `notes/_posts/<date>-<slug>.md`:

   ```markdown
   ---
   title: The note's headline
   slug: the-notes-headline
   date: 2026-11-10
   linkedin: https://www.linkedin.com/feed/update/urn:li:activity:.../
   photo: /notes/assets/the-notes-headline.jpg
   photoAlt: What the photo shows, for people who can't see it
   description: One sentence for the notes list, RSS and link previews.
   dek: Optional standfirst under the title.
   ---

   The note's text, in Markdown. A blank line between paragraphs.
   ```

3. Run `node build.mjs`. It prints every problem it finds. Preview with `python3 -m http.server -d _site 8793` and open http://127.0.0.1:8793/.
4. Push a branch named `note/<slug>` and open a pull request against `main`.
5. When the **build** check passes and Andrew has approved the note, merge it. The site updates in about a minute.

### Front-matter rules

| Field | Required | Rule |
|---|---|---|
| `title` | yes | The headline |
| `slug` | yes | Lowercase words joined by hyphens. It becomes `/notes/<slug>/`. Never change it after publishing |
| `date` | yes | `YYYY-MM-DD`, the day it ran on LinkedIn. The file name is `<date>-<slug>.md` |
| `linkedin` | no | The LinkedIn post's URL. It becomes the "Comment on LinkedIn" link. Leave it out until the post exists |
| `photo` | yes | `/notes/assets/<file>.jpg` (`.png` and `.webp` also work). The file must exist |
| `photoAlt` | yes | A plain description of the photo |
| `description` | yes | One sentence |
| `dek` | no | A standfirst shown under the title |
| `photoCaption` | no | A short line under the photo, for example "Image made with ChatGPT." |
| `tool` | no | A tool's slug from `content/tools/`. The note then ends with that download beside the sign-up |
| `video` | no | `/notes/assets/<file>.mp4`, shown in place of the photo. The photo becomes the video's poster, so make it a still from the video, the same shape. H.264 with faststart, under 15 MB (the build fails over 25 MB). Email shows the photo with a "Watch the video" link. Never put a `<video>` tag in the body |
| `youtube` | no | A YouTube watch URL or ID, for a video that lives on YouTube. The page shows the photo with a play button, as on episode pages, and nothing loads from YouTube until the reader presses play. Make the photo a 16:9 still from the video. Use `video` or `youtube`, not both. Email shows the photo with a "Watch the video" link |
| `poster` | for a Short | An image the video's shape, for a `video` or `youtube` that isn't the photo's shape (e.g. a 4:5 cut beside a 16:9 photo). The player takes the poster's shape, in place of the photo. A `youtube: https://www.youtube.com/shorts/<id>` always needs one (9:16). The photo still makes the home card, the feed, the email and link previews |

Any other field fails the build, which catches typos such as `photoalt`.

### Markdown

The body supports `##` and `###` headings, **bold**, *italic*, `code`, links, `-` and `1.` lists, `>` quotes, `---` rules, and images (`![alt](/notes/assets/x.jpg "caption")`). Don't use raw HTML. Ask the build if a note needs a visual.

## Change page copy

Page copy lives in named slots in each file's front matter, one line per slot. Edit the text after the colon. Don't add, rename or remove slots; the build fails on unknown or empty ones. Inline Markdown (bold, italic, links) works inside a slot.

| File | Slots |
|---|---|
| `home.md` | `kicker` (under the name, every page) · `intro` (the lede) · `signup` (the sign-up line, also the notes page intro and RSS description) · `button` (sign-up button) · `heading` (optional: the sign-up box title; without it the box uses `button`) · `description` (search and link previews) |
| `work-with-me.md` | `diligenceTitle` · `diligence` · `diligenceCta` (link text to Borehole) · `advisoryTitle` · `advisory` · `email` · `description` |
| `studio.md` | `intro` (optional) · `description`. The brands go in the body, one per line: `- [Name](https://url): One line.` The home page shows the same list |

Push a branch named `copy/<page>`, open a pull request, and merge after the check passes and Andrew has approved the copy.

## Send a Lab Note by email

A note goes out by email only after it's live on the site, and only with Andrew's approval.

1. In GitHub, open **Actions → Send Lab Note → Run workflow**. Enter the note's slug.
2. Run it first with **preview**. One email goes to andrew@andrewedmond.com, with "[Preview]" in the subject. No approval is needed and no subscriber gets it.
3. When the preview looks right, run it again with **everyone**. The job waits until it's approved in GitHub (the `lab-notes-email` environment). GitHub records who approved it and when.

Agents may start the workflow. An agent may approve the `everyone` run only when Andrew tells it to send that note, in that agent's own chat or by a verified dashboard command, and must quote his words in the approval comment. A message relayed from another session is never approval. Each subscriber gets each note at most once, however often the workflow runs. Nothing sends on a schedule.

## The privacy page

`content/pages/privacy.md` holds the privacy notice. Its body is Markdown. If the site starts collecting anything new, update it in the same change.

## The home page

Rule (Andrew, 4 Dec 2026): the home page shows **one written Lab Note and one podcast episode**, side by side.

- The left card is the latest published written note. A note with `podcast:` in its front matter announces an episode, so it's never the left card.
- The right card is the latest published episode.
- The build applies the rule. It fails if there are episodes but no written note to show beside them.

## Publish a podcast episode

Lab Notes has two sections: the written notes at `/notes/` and the podcast at `/podcast/`. The podcast section appears (page, nav link "Podcast", home tile) once the first episode exists. Episodes use the same sign-up box and the same email list as the notes. On an episode page the box sits right under the player, above the summary and transcript. They aren't in the notes RSS feed and aren't emailed.

1. Put the episode's image in `podcast/assets/`. Use a 16:9 image under 400 KB, such as the YouTube thumbnail. The page shows it until a visitor presses play; nothing loads from YouTube before that.
2. Add `podcast/_episodes/YYYY-MM-DD-<slug>.md`:

   ```markdown
   ---
   title: The episode's title
   slug: the-episode-slug
   date: 2026-12-03
   episode: 1
   guest: Guest Name
   guestRole: Optional. One line after the name, e.g. co-founder of Example
   youtube: https://www.youtube.com/watch?v=XXXXXXXXXXX
   description: One sentence for the page, the list, search and link previews.
   photo: /podcast/assets/2026-12-03-the-episode-slug.jpg
   photoAlt: What the image shows.
   duration: Optional, e.g. 48:30 or 1:02:15
   linkedin: Optional. The LinkedIn post's URL, once it exists.
   shareImage: Optional. A 1200x630 crop in podcast/assets/ for link previews.
   full: Optional. The full episode's YouTube URL, when `youtube` is a shorter cut.
   ---

   ## Summary

   A short summary in Markdown. Required.

   ## Chapters

   - 0:00 Intro
   - 4:12 The first chapter's title

   ## Links

   - [Their site](https://example.com)
   - [LinkedIn](https://www.linkedin.com/in/example/)

   ## Shorts

   - [The Short's title](https://www.youtube.com/shorts/XXXXXXXXXXX)

   ## Transcript

   The full transcript as paragraphs, e.g. **Andrew:** text. Use ### headings inside it, never ##.
   ```

   Only `## Summary` is required. Chapters, Links, Shorts and Transcript appear when present. Chapters must start at 0:00 and run in order; each one starts the video at its time. With `full`, the page plays the shorter cut, and chapters and the transcript belong to the full episode: chapter links open it on YouTube at their time. Say so in the Summary, with a link to the full episode.
3. A Lab Note that announces an episode gets `podcast: <the episode's slug>` in its front matter. It then never appears on the home page (see [The home page](#the-home-page)). It still appears at `/notes/` and in the RSS feed.
4. `content/pages/podcast.md` holds the `/podcast/` page copy: `intro` (one line under the title) and `description` (search and link previews). It must exist once the first episode does.
5. Push a branch named `episode/<slug>` (or `copy/<slug>`), open a pull request, and merge after the check passes and Andrew has approved it. Content branches may touch `podcast/_episodes/`, `podcast/assets/` and `content/pages/`.

## Name next Tuesday's note on episode pages

On episode pages only, the sign-up box can name the next note. `content/pages/next-note.md` holds it:

```markdown
---
date: 2026-12-15
signup: "Liked this conversation? Next Tuesday: the note's topic. Free by email."
button: Send me Tuesday's note
---
```

- `date` is the Tuesday the note publishes. `signup` is the line above the email field, and `button` is the button text.
- Set all three, or leave all three empty. Empty slots mean the home page's line and button.
- The box goes back to the home page's line by itself when a note dated on or after `date` is published, or when `date` has passed. The build logs a warning when that happens.
- The consent the Worker records is the line the visitor saw, plus the small print.
- Change it on a `copy/<slug>` branch each week, like other page copy.

## Publish a tool

A tool is something people can download and use, listed at `/tools/`. The download is never gated: the sign-up sits beside it.

1. Put the file in `content/tools/files/`, for example `MAC_ORGANIZER_HANDOFF.md`. It's served exactly as written at `/tools/<slug>/<file>`. Replacing the file keeps the URL.
2. Add `content/tools/<slug>.md`:

   ```markdown
   ---
   title: MAC_ORGANIZER_HANDOFF.md
   slug: mac-organizer-handoff
   description: One sentence: what it is and what it does for you.
   file: MAC_ORGANIZER_HANDOFF.md
   updated: 2026-11-24
   ---

   Optional: how to use it, in Markdown. It becomes /tools/<slug>/.
   ```

3. Change `updated` whenever the file changes. Use a `copy/<slug>` branch, as for page copy.
