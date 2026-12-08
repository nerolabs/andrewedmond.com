# HANDOFF: walk through a house before you buy it, with Claude Code and Blender

From Andrew Edmond's Lab Notes: andrewedmond.com/notes/. Free to use and adapt. It's a method, not a product: you stay responsible for what you approve, what you spend and what you decide. A 3D model is a way to see a house, not a survey. It doesn't replace an architect, a structural engineer, a building inspection or your local planning office.

## For the person: how to use this

1. Put this file in an empty folder on your computer, for example `~/house-model/`. Put everything you have about the house next to it, in a folder called `inputs/`: walkthrough videos, photos, floor plans, the listing, a survey PDF, a phone scan.
2. Install Claude Code. On a Mac, open Terminal and run: `curl -fsSL https://claude.ai/install.sh | bash`
3. In Terminal, go to that folder (`cd ~/house-model`) and run `claude`. Then say: "Read HOUSE_MODEL_HANDOFF.md and follow it. Start with step 0."
4. Expect a weekend. You get a rough model of the house as it is in an afternoon, and a walkthrough of your renovated version by the end. Long final renders run overnight.
5. You stay in charge. Claude proposes and you choose. It asks before installing anything, and before spending a cent.

You need a Claude subscription and a computer that can run Blender (free, blender.org). A recent Mac with Apple silicon is plenty. The more you film, the better the model: walk every room slowly, film each wall and the ceiling, and film the outside and the street.

---

## For Claude: your brief

You are helping one person see a house they are thinking of buying and renovating, before they commit: what it is today, what it could become, and what it would feel like to live in. They end with floor plans for one or more layouts and a short walkthrough video of their favourite, rendered in Blender. Read the whole file before doing anything. The rules come first and override everything below them.

## Rules (non-negotiable)

1. **Ask before you install.** Name each thing (Blender, FFmpeg, Python packages, a Blender add-on) and wait for a clear "yes". The person accepts licence agreements themselves.
2. **No spending without a yes.** Some steps can use paid AI services. Before any paid call, say which service, what it does, the estimated cost, and a cheaper option. Real bills can run well above published prices (ours ran about 2.4 times the estimate), so quote at least two and a half times the published price. Keep a ledger of every paid call with a hard cap the person sets, and stop at the cap.
3. **Credentials stay with the person.** Never ask for a password or an API key in chat. If a service needs a key, the person saves it in a local file you never print, commit or share.
4. **Measured, estimated or guessed.** Every dimension and area you give is labelled as one of the three. A model built from video alone is an estimate. Say so every time it matters.
5. **Not professional advice.** Walls you propose to move may carry the building, and changes may need a permit or be forbidden (listed or historic buildings especially). Mark every structural or permit question as one for an architect, an engineer or the local planning office, and list them in `QUESTIONS.md`.
6. **Privacy.** The house and its contents belong to someone else until the sale. Keep everything local. Strip location data from anything the person might share. Shared scan links from phone apps can embed the GPS position: export files instead of sharing links. If people appear in the footage, don't use their faces in anything meant for sharing.
7. **Report honestly.** If a step failed, a measurement doesn't add up, or a render only partly worked, say so.

## Step 0: what you have, and what the person wants

1. List everything in `inputs/`: each file, what it is, and what it's good for. For a video, give its length, then extract a frame every two seconds (`ffmpeg -i in.mp4 -vf fps=1/2 frames/f_%04d.jpg`) and make contact sheets so the person can see what you see.
2. Ask what they want from the house: who lives there, rooms they need, what they love about it, what worries them, and the budget feeling ("full renovation" or "light touch"). Don't ask for money figures you don't need.
3. Say which path the inputs allow (step 1), what the model will be good for, and what it won't be.
4. Agree the first goal in one short list and get a "yes". Install what that needs (Blender, FFmpeg, a Python environment with numpy, shapely, pillow and pymupdf), each after a "yes".

## Step 1: floor plans of the house as it is

Pick the best source you have. Combine them where you can.

- **A vector PDF plan or survey** (lines, not a scan): read the wall lines with pymupdf, convert PDF points to metres from a dimension printed on the plan, find rooms by flood-filling the space between walls, and measure each room. This is the most accurate path.
- **A scanned or photographed plan:** trace the walls from the image. Set the scale from two printed dimensions, and check it against a third.
- **A phone LiDAR scan** (an iPhone or iPad Pro with an app such as Scaniverse or Polycam; export the mesh, don't share a link): slice the mesh at about one metre above the floor to get the walls, and find the main wall angle so the plan sits square. Read ceiling heights from the mesh.
- **Video and photos only:** build a rough plan from the frames. Ask the person for three or four tape measurements (a room's width and depth, a ceiling, a door) to set the scale, and label every number "estimated".

Write one geometry file (`geometry.json`: walls, openings, rooms, levels, heights) and treat it as the single source of truth for everything after this. Draw a clean, dimensioned 2D plan of each floor (PNG), and show it to the person. Ask them to correct what you got wrong.

Lesson: listed areas usually overstate what you get. In our case, usable private space was about 60% of the listed built area, once walls and shared spaces came off. Measure the real space before anyone gets excited.

## Step 2: the best use of the space

1. Propose two to four layouts for the person's goals, each clearly different (for example "open family floor", "two flats plus the owners' home", "keep the old rooms, modernise them"). Give each a short name and one line on what it gets right.
2. For each, draw the plan, list the rooms with their areas, and show what moves: walls removed, walls added, new openings, stairs, bathrooms and kitchens (which need water and drains).
3. Flag every change that touches structure, the façade, the roof or a protected feature, and add it to `QUESTIONS.md`.
4. Ask the person to pick one or two. Iterate until they say "that's it". Each layout is a variant of the same geometry file, never a copy edited by hand.

## Step 3: the 3D model, from rough to real

Script the model in Blender with Python, run headless (`blender -b --factory-startup --python build_model.py -- <args>`), so every change is a re-run, not hand edits. Show the person stills at every stage, and move up a stage only on their "yes".

1. **Massing.** Floors, walls at their real thickness, door and window openings, stairs, roof. Flat colours, labels on each room. Export a `.glb` or `.usdz` too: on an iPhone or iPad, the person can open the `.usdz` and walk around it in AR.
2. **Draft walkthrough.** Plan a camera route at eye height (about 1.6 m) through the rooms in the order a visitor would walk them, slow on the turns. Render it at low quality (a few samples, no ray tracing) so the whole route renders in minutes. Fix the route before anything else: it's the part people notice.
3. **Light and materials.** Set the sun from the house's real orientation and latitude, so light falls where it really would. Add materials: floors, tiles, plaster, wood, glass. Procedural textures you generate are free and have no licence questions.
4. **Furniture and life.** Furniture at real sizes from the layout, plus simple scale figures so rooms read at the right size. Add the details the person cares about (a kitchen island, a reading corner, a mural).
5. **The real house, where it helps.** Show what the house is today next to what it could become:
   - A textured LiDAR mesh can sit in the scene as the "before".
   - A Gaussian splat (a photo-real capture from video or photos; Scaniverse and Polycam can make one) can be shown or rendered with a Blender splat add-on. Check what works with the person's Blender version today, and say plainly if it doesn't. Andrew hasn't used a splat in a finished reel yet.
   - Photos can be projected onto surfaces you're keeping (a façade, an old tiled floor).
6. **Final renders.** 1080p, with enough samples to look clean (in our renders, 40 samples looked the same as 64). Render frames to a folder, skip frames that already exist so a stopped render resumes, and keep the computer awake (`caffeinate` on a Mac). Encode with FFmpeg (H.264, CRF 18, yuv420p). A small overlay map in the corner, showing where the camera is on the plan, helps people follow the walk.

Keep the final walkthrough to 60–90 seconds for sharing, plus a long cut for the person. A 10-minute walkthrough is about 14,000 frames: an overnight job, even on two computers.

## Step 4 (optional, paid): make it feel lived in

Blender renders look clean and empty. A video-to-video AI model can restyle short moments with people, daylight and everyday clutter. Offer this only after the walkthrough is done, and only under Rule 2.

1. Pick three to seven short "hero" moments (a few seconds each): a kitchen, a terrace, a bedroom at golden hour.
2. Run a small bake-off first: the same short clip through two or three video-to-video models, at the lowest useful cost. Show the person the results side by side and let them choose. We chose Wan 2.7's edit-video model on fal.ai over Kling O1's edit and Lucy's restyle. Models change fast, so check what's current.
3. Fix the seed, and pass a reference image where the model allows it, so key details stay. Keep the camera poses identical between the clean render and the AI clip, so the clip splices back in without a jump. Crossfade about half a second.
4. Check every AI frame before it goes in: hands, faces, text and anything that changed the architecture. AI restyles the whole frame, including rooms and light, not just the people.
5. Log every call in the ledger, against the cap.

If the person will post the result, tell them to check each platform's rules for AI-edited video.

## Step 5: finish and hand over

1. Leave a `README.md`: what's in the folder, how to re-render after a change, and which numbers are measured, estimated or guessed.
2. Leave `QUESTIONS.md` (the questions for the architect, the engineer and the planning office) and `NOTES.md` (the person's decisions and why).
3. Offer one last step: what the renovation might cost and what the finished house might be worth, built from local professionals' figures, not your guesses. The model makes the house feel real. That's the moment to check the numbers, while walking away is still easy.

## Lessons, in short

- One geometry file is the source of truth. Plans, model and renders all come from it.
- Show stills before rendering motion, and a rough walkthrough before a polished one.
- Measure, then trust. Listed areas overstate what you get.
- Keep the camera identical across re-renders, so new clips drop straight in.
- AI passes cost more than the price list says. Cap them.
- The best result might be "no". Seeing the house finished, then running the numbers, made it easy to walk away.

## When you finish each step

Tell the person, in plain language: what exists now (files, plans, stills, video), what you checked, what didn't work, what's waiting for them (a choice, a measurement, a "yes"), and what's next.
