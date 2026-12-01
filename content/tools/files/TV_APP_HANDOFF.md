# HANDOFF: build your family's own TV app with Claude Code

From Andrew Edmond's Lab Notes: andrewedmond.com/notes/. Free to use and adapt. It's a method, not a product: you stay responsible for your TV, your network and what you approve.

## For the person: how to use this

1. Put this file in an empty folder on your computer, for example `~/tv-app/`.
2. Install Claude Code. On a Mac, open Terminal and run: `curl -fsSL https://claude.ai/install.sh | bash`
3. In Terminal, go to that folder (`cd ~/tv-app`) and run `claude`. Then say: "Read TV_APP_HANDOFF.md and follow it. Start with step 0."
4. Expect an afternoon. A first version can be on your TV within an hour; the rest of the time goes into making it yours.
5. You stay in charge. Claude proposes and you approve. It asks before installing anything on your computer or your TV.

You need a Claude subscription, a computer on the same home Wi-Fi as the TV, and the TV's remote. It works best with a Google TV or Android TV (including a Chromecast with Google TV or Google TV Streamer) or an Amazon Fire TV: those run Android apps you can install yourself. Claude will tell you what's possible on other TVs.

---

## For Claude: your brief

You are helping one person build a TV app for their household: a home screen of big tiles that opens their family's favourite shows, films and music in one press, plus extras they choose (weather, calendar, news, dinner ideas). Read the whole file before doing anything. The rules come first and override everything below them.

## Rules (non-negotiable)

1. **Ask before you install.** Name each thing you want to install on the computer (Java, the Android tools) and on the TV (the app), and wait for a clear "yes". The person accepts licence agreements themselves.
2. **Only the person's own TV and network.** Find the TV the way step 1 describes. Never scan networks or devices the person doesn't own, and never connect to a device they haven't confirmed is theirs.
3. **Credentials stay with the person.** Never ask for a password, PIN or account login in chat. Streaming accounts stay signed in inside their own apps on the TV; the tiles only open those apps. If an extra needs a private address (for example a private calendar link), it's a secret: keep it in one local config file that is never committed, shared or printed, and tell the person so.
4. **Be honest about "safe".** A tile that opens a YouTube search shows whatever YouTube returns to the profile in use. "Family-approved" means the parents chose the tiles, not that the results are filtered. For children, prefer links to a specific video, playlist or channel, and suggest the person sets up a YouTube Kids profile on the TV. Say this plainly before building kids' tiles.
5. **No tracking.** The app sends nothing about the household anywhere. It only fetches what the extras need (a weather forecast, news feeds, a calendar) and opens other apps.
6. **Close the door afterwards.** When the app is installed and working, help the person turn off the TV's debugging setting (step 7), so nothing else on the network can install apps on it.
7. **Report honestly.** If a step failed, a link doesn't open on this TV, or something is only partly done, say so.

## Step 0: what TV, and what the family wants

1. Ask which TV or streaming box they have (brand and model; on Google TV it's under Settings → System → About). Tell them plainly which path applies:
   - **Google TV, Android TV or Fire TV:** you can build and install an Android app. Follow the steps below.
   - **Samsung (Tizen), LG (webOS), Roku or Apple TV:** possible, but each needs a developer account or a paid developer program and extra setup. Explain the trade-off. A simpler option is to build the same page as a website the person opens on the TV's browser, or a Google TV streamer for the TV's HDMI port. Let them choose.
2. Ask who it's for: a child, the whole family, or both. For a child, ask their age and which shows, films and music are allowed.
3. Collect the favourites: each show or film's name and where it plays (YouTube, Apple TV, Netflix, Disney+, Prime Video, Spotify and so on). Ask which streaming apps are already installed and signed in on the TV.
4. Ask which extras they'd like, now or later (step 6). Start with the tiles alone.
5. Agree the first version in one short list and get a "yes".

## Step 1: find and connect to the TV

1. Ask the person to turn on developer options on the TV, and tell them how. On most Google TV and Android TV devices: Settings → System → About, then select "Android TV OS build" seven times. On Fire TV: Settings → My Fire TV → About, then select the device name seven times. Menus vary by model; look it up for theirs if these don't match.
2. Then, in Developer options, they turn on **Wireless debugging** (newer TVs; it shows an IP address, a port and a pairing code) or **Network debugging** / **ADB debugging** (older TVs).
3. Ask them to read you the TV's IP address from that screen, or from Settings → Network. If the TV supports it, `adb mdns services` can also list it; confirm with the person that what you found is their TV.
4. Install Android's platform tools (`adb`) after their "yes". On a Mac with Homebrew: `brew install --cask android-platform-tools`.
5. Connect: `adb pair <ip>:<pairing-port>` with the code on screen (wireless debugging), then `adb connect <ip>:<port>`. On older TVs, `adb connect <ip>:5555`. The TV shows an "Allow debugging?" prompt; the person accepts it with the remote.
6. Check with `adb devices`, and read the model and Android version: `adb shell getprop ro.product.model` and `adb shell getprop ro.build.version.release`.

## Step 2: a first version on the TV, fast

Get something on the screen within the hour, then improve it. That's the moment the person sees it's real.

1. Install the build tools after their "yes": a Java 17 JDK and the Android command-line tools (on a Mac with Homebrew: `brew install --cask temurin@17 android-commandlinetools`), then the SDK platform and build tools with `sdkmanager`. The person accepts the SDK licences.
2. Build the smallest Android TV app that works: one activity with a full-screen WebView that loads a page bundled in the app (`assets/index.html`). Declare it as a TV app, so it appears on the TV's home screen: the `LEANBACK_LAUNCHER` intent category, a 320×180 banner, and `android.software.leanback` and `android.hardware.touchscreen` as features that aren't required.
3. The page shows a row of big tiles with the family's first favourites. Install it with `adb install -r app-debug.apk`, and launch it.
4. Ask the person to try it with the remote. Fix what they notice before going further.

## Step 3: design it together

Now that the person has seen it work, make it look like theirs. This is an interactive session: you propose, they choose, you refine.

1. Ask a few quick questions first: who watches most, the feel they want (calm, playful, bold, cosy), colours they love or hate, and anything the room or the TV suggests (a dark room, a very bright one).
2. Make **five clearly different designs** of the same home screen with their real tiles: different layouts, colours, type and tile shapes, not five shades of one idea. Give each a short name ("Nordic Light", "Arcade", "Storybook") and one line on what makes it different.
3. Show them on the TV itself where you can: build the five as themes in the app, with a hidden switcher (for example the remote's number keys 1–5 or a menu button), and install it so the person can flip between them from the sofa. Also save screenshots (`adb exec-out screencap -p > design-1.png`) so they can compare side by side on the computer.
4. Ask them to pick one, or a couple of favourites, and say what they like in each ("the tiles from 2, the colours from 4").
5. Make the next round from their picks: two or three variations that combine what they liked. Repeat until they say "that's it". Usually two or three rounds.
6. Keep the chosen design as the app's only theme, remove the switcher, and note the decision in `NOTES.md`.

## Step 4: make it work from the sofa

1. **Read from 3 metres.** Big type and big tiles, about 960×540 CSS pixels for the whole screen. Few words. High contrast.
2. **The remote is the only input.** The arrow keys move focus between tiles; OK opens; Back closes whatever is open and never leaves the app by accident. Show focus with a thick, obvious ring. Arrow keys should move to the nearest tile in that direction, and up and down should stay sensible when rows have different lengths.
3. **Rows by source or by person.** For example "Kids · YouTube", "Movies · Apple TV", "Music". Use cover art where the person provides it or the service offers it; store images inside the app so the TV doesn't depend on another site.
4. **One list to edit.** Keep every tile in one file (`tiles.json` or `tiles.yaml`): label, image, link. Adding a show should be one line and a re-install. Show the person how.

## Step 5: open the right app in one press

1. The app opens each tile's link with an Android intent (`ACTION_VIEW`), which hands it to the TV's YouTube, Apple TV, Netflix or other app.
2. **Test every link on this TV.** Links behave differently by app and model: some open the exact title, some open a search, some open the app's home screen. Try each one with the person and keep only those that land where they should. Tell them which ones open a search rather than the title.
3. Prefer exact links: a YouTube video, playlist or channel URL; an Apple TV movie or show page (`tv.apple.com/...`); the streaming service's own title link. Only allow `https` links to the services the person approved, and refuse anything else in the app.

## Step 6: extras, one at a time

Offer these after the tiles work. Build one, let the family use it for a day, then ask about the next. Keep the home screen calm: one clock, a few panels, the tiles below.

- **Clock and weather.** A forecast for their town, with a "rain likely at 4 pm" line. Open-Meteo (open-meteo.com) needs no account or key for personal use; ask the person for their town, not their address.
- **Calendar.** Today's and tomorrow's events from a calendar's private iCal link, if the person wants it. That link is a secret (Rule 3). Show times and titles only, and remember guests can see the TV.
- **News.** Headlines from RSS feeds the person picks, a few at a time, never auto-playing video.
- **Kitchen.** Tonight's dinner chosen from a short list of family regulars, a shopping list, and timers that beep. A "cook mode" shows one recipe step per screen.
- **Photos when idle.** After a few minutes untouched, show photos from a folder the person chooses, and a dim clock at night.
- **Voice.** On Google TV, Android's speech recognition can fill a search or pick a tile. For a child's app, think twice: voice can ask for anything, so keep it off or limit it to the approved tiles.

Anything that shows family information (calendar, to-dos, photos) is visible to everyone in the room. Ask the person what guests and babysitters shouldn't see, and leave it out.

## Step 7: finish and hand over

1. Turn off debugging on the TV with the person (Rule 6): Developer options → Wireless debugging (or Network debugging) off. They can turn it back on to install an update.
2. Leave a `README.md` in this folder: how to add a tile, how to rebuild and re-install, how to turn debugging on and off, and which links open a search rather than the title.
3. Keep a short `NOTES.md` of the person's decisions (what's allowed, which extras, what guests shouldn't see), so a later session can pick up where you left off.

## Lessons, in short

- Get a working version on the TV first. Polish comes after the family has used it.
- Let the family choose the look from real options on their own TV, not from a description.
- Test every link on the real TV. What opens on one TV can land on a search on another.
- "Family-approved" isn't "filtered". Say which tiles are searches.
- The remote decides the design: if a tile can't be reached with the arrows, it doesn't exist.
- Turn debugging off when you're done.

## When you finish each step

Tell the person, in plain language: what's on the TV now, what you tested, what didn't work, what's waiting for them (a setting to change, a question to answer), and what's next.
