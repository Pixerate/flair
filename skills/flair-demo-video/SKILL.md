---
name: flair-demo-video
description: Use when making a demo video of an app from its screen recordings with @pixerate/flair - an app store preview, a launch or walkthrough video - writing the DemoVideo plan (recordings and marks, clips, framings, camera keys, captions, cards), choosing a theme and fonts, rendering it with `flair demo render`, checking stills and the poster frame, and handing the master to a delivery spec. For single effects or hand-built scenes, use flair-use.
---

# Demo videos of an app

A demo video is a short plan, a `DemoVideo`, that `demoVideoScene` (from `@pixerate/flair`) compiles into a scene: footage of the app's window on a stage, camera moves between named framings, captions, opening and end cards, and a cut between shots. `npx flair demo render plan.json` compiles it, prints its issues, and renders it in headless Chrome. This skill covers making the video; a store's rules (lengths, sizes, what may be shown) live in the delivery spec you hand it to, not here.

## 1. From recordings to a plan

Start from the recordings and their marks: a capture tool (such as `@pixerate/circus/capture`) gives the footage, the marks (seconds from the first frame, logged as the app did each step) and the window's size in points. Write the plan as JSON next to them:

```json
{
  "name": "notes-preview",
  "stage": { "width": 1920, "height": 1080, "fps": 30 },
  "theme": "apple",
  "poster": 0,
  "recordings": {
    "notes": { "video": "notes/footage.mov", "marks": { "p1": 5.2, "p1-typed": 8.4, "end": 13.4 }, "pointSize": [1280, 800],
               "framings": { "line": [40, 150, 700, 120], "table": [10, 367, 420, 170] } }
  },
  "timeline": [
    { "type": "splash", "dur": 3, "text": "Notes" },
    { "type": "footage", "source": "notes", "open": "line",
      "clips": [{ "from": "p1-0.3", "to": "p1-typed", "rate": 2 }, { "from": "p1-typed", "to": "end-0.3" }],
      "camera": [{ "at": "p1-typed", "move": "camera-glide", "frame": "table", "ms": 1000 }],
      "captions": [{ "at": "p1+1", "dur": 5, "text": "Type fast. It tidies up behind you." }] },
    { "type": "end", "dur": 3.4, "headline": "Just write.", "subhead": "Some features need a subscription.", "icon": "icon.png" }
  ]
}
```

- **Stage**: the destination's size and frame rate (a destination preset gives them). Render at that size, not larger.
- **Marks**: a mark name with seconds added or taken away (`"p1-typed+0.4"`, `"end-0.3"`) or plain seconds. Prefer marks to seconds: a new recording moves every mark, and the plan follows. Start a clip a little before its mark (a mark can come about 0.1 s before the frame that shows the change).
- **Clips** play back to back through one retime. Speed up typing (`rate` near 2), never the result: a reader has to see what changed. Above about 2.5 animations catch mid-change.
- **Framings** are `[x, y, width, height]` in window points, padded 8% on screen. `"stage"` is the whole window. Frame the part the caption talks about; a framing much smaller than a third of the window is too close to read.
- **Paths** in the JSON (videos, the icon, a theme file, font files) are relative to the plan.

## 2. Pacing & timing

Lead with the payoff rather than a full product tour: show the active workspace or result within the first ~2 s, or straight after a short splash card (skip login, setup clicks, and dead air), focus on 1–3 core features, alternate wide orientation framings with brief close-ups that return to full-window context, and write outcome-focused captions rather than narrating clicks.

The compiler enforces the rules a demo video needs; know them so the plan asks for what it gets:

- A footage shot holds its camera still while the cut into it crosses; a `move` never starts before the one ahead of it ends. Keys are pushed later, not dropped, so a key that lands late is a sign the shot is too busy.
- A move still running when the cut out starts is a warning: start it earlier, shorten it, or lengthen the clip.
- `open` names the framing a shot starts on under the cut in, so a cut from one close-up to the next keeps its scale.
- A `hold` move (`camera-ken-burns`) drifts for its `ms`, then rests; use it on a finished result, not during typing.
- Captions: one line, one idea, on screen at least about 2.5 s plus 0.3 s a word, faded as one layer. Previews autoplay muted, so every point is made in words.
- Cards (`splash`, `title`, `end`) play their effect to rest before the cut out arrives; a card shorter than the cuts either side of it is a warning.

## 3. Theme and fonts

`theme` is `"apple"`, `"material"`, `"web"`, a `DemoTheme`, or (for the CLI) a path to a theme `.json`. `DEMO_THEMES` holds the starting points; a brand extends one with its colours (`page`, `surface`, `ink`, `muted`, three `accents`) and its effects (`backdrop`, `splash`, `headline`, `cut`), whose colour controls take the accents unless values say otherwise (`"accent1"`, `"page"`…). Match the platform the app runs on: `apple` for Mac and iOS apps, `material` for Android, `web` otherwise.

Fonts are CSS families, and a family draws only where the rendering browser has it. Headless Chrome has no `ui-serif` or `-apple-system`, so the `apple` theme falls back to Georgia and the system sans-serif there. For the brand's letters, add `fonts.files`: `[{ "family": "New York", "src": "fonts/NewYork-Bold.otf", "weight": 700 }]`, embedded in every word that names that family. Flair ships no font files: use files your team may use under their licence (Apple's SF Pro and New York come from Apple's developer site under Apple's terms; Roboto Flex is under the SIL Open Font License).

## 4. Render and check

```bash
npx flair demo render plan.json --check                                 # compile only: issues, shots, poster
npx flair demo render plan.json --no-video --stills 2,8,14,20,27        # stills and a contact sheet
npx flair demo render plan.json -o out/preview.mp4 --poster out/poster.png
```

The render needs Chrome or Chromium (`CHROME_PATH`, or `npx playwright install chromium`) and ffmpeg. Footage is made into seekable VP9 WebM once (kept in the temporary folder), so any Chrome decodes it.

- Fix every error first: nothing renders while there is one. Then read every warning; each names the shot.
- Check with stills, not by watching: one still mid-way through each shot and one on each caption. Read the caption against what the framing shows; check the window is not cut by the frame, and the cut is clear of the still.
- **Pre-delivery QA checklist:**
  - Confirm every card and caption matches the brief word-for-word and stays legible inside safe margins without overlapping UI chrome.
  - Check cut boundaries and animated transitions for flicker, stray black frames, or camera moves still running across a cut.
  - When animating data or chart visuals, verify displayed numbers and labels match their source values.
  - Disclose review coverage honestly (stills verify framing, copy, and colour at sampled timestamps, not continuous between-frame motion or final audio mix) and cap blind fix-and-rerender loops at two passes before asking.
- **The poster** is the one still a store shows. Left out, it is the first frame, so open on a splash or title card that reads as a still, or set `poster` (seconds, or a shot's `id` or type with seconds: `"splash+2.6"`). It must be still: no cut drawing, no caption fading, no camera move, no card effect playing; the compiler warns otherwise. The render prints it as `HH:MM:SS:FF` at the stage's frame rate: that is the timecode the upload step takes.
- `flair demo render` writes a high-quality master (H.264 at CRF 18, no audio). It is not the delivery file.

## 5. Hand off to a delivery spec

A store or network has its own rules: length, size, frame rate, codec, profile, audio track, file size. Take them from a delivery spec, not from memory: `@pixerate/circus/destinations` has presets (`mac-app-store-preview`, `iphone-6.9-preview`, `ipad-13-preview`, `play-store-promo`, social sizes), each naming its source page. Encode the master to the spec with `transcodeToSpec` from `@pixerate/media-core` (it adds the silent stereo track a store wants and checks the result), and upload with the destination's own tool (`uploadAppPreview` in `@pixerate/circus/appstore` sets the poster timecode). Set the plan's `stage` from the same preset, so nothing is scaled on the way.

## Rules

- The project needs `@pixerate/flair` installed; `npx flair` runs its copy.
- Show only what the app does in the recording. Captions and cards go around the footage; they never stand in for a feature.
- Agents editing a scene through Flair's agent tools write a plan with `write_demo_video`, which refuses a plan with errors and returns the shots, the poster and the warnings.
- In code, `@pixerate/flair/node` does what the CLI does: `renderDemoVideo` takes the plan and `{ outputPath, stills, poster }`, `renderScene` renders any scene, and `prepareDemoVideo` reads a plan's theme file and font paths first.
