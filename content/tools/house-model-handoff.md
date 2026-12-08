---
title: HOUSE_MODEL_HANDOFF.md
slug: house-model-handoff
description: A brief you hand to Claude Code to turn the videos, photos and floor plans of a house you're considering into measured plans, a few layouts for what it could become, and a Blender walkthrough of your favourite, with an optional AI pass that makes it look lived in.
file: HOUSE_MODEL_HANDOFF.md
updated: 2026-12-08
---

## How to use it

1. Download HOUSE_MODEL_HANDOFF.md.
2. Open Terminal: press Command-Space, type Terminal, and press Return.
3. Install Claude Code. Paste this line and press Return: `curl -fsSL https://claude.ai/install.sh | bash`
4. Make an empty folder for the work, with a folder inside it for what you have about the house: `mkdir -p ~/house-model/inputs`
5. Move the file into it. Your browser saves to Downloads unless you changed that: `mv ~/Downloads/HOUSE_MODEL_HANDOFF.md ~/house-model/`
6. Copy your walkthrough videos, photos, floor plans and the listing into `~/house-model/inputs/`.
7. Go into the folder: `cd ~/house-model`
8. Start Claude Code, and sign in when it asks: `claude`
9. Say: "Read HOUSE_MODEL_HANDOFF.md and follow it. Start with step 0."

Film the house slowly: every room, each wall and the ceiling, the outside and the street. A floor plan or a phone LiDAR scan makes the model far more accurate; without one, have a tape measure ready for three or four measurements. Expect a weekend, with the long final render running overnight. Blender is free. Claude asks before installing anything, and before any paid AI step.

Using a different AI coding agent? Give it the same file. It's plain instructions, written for Claude Code, and other agents can follow it too.

Any house, anywhere. Ours was an old patio house in the south of Spain, and we didn't buy it.
