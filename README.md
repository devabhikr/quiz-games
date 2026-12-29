# Quiz Games

Make long quiz videos for YouTube in the browser with a timeline editor: put ready blocks in order (intro, game rounds, ending), fill in the question cards, watch the preview, then export an MP4 or WebM video. No server, no sign-in.

Live (once GitHub Pages is on): https://devabhikr.github.io/quiz-games/

The voices, the video export and the sounds were copied from [ProDraw Studio](https://github.com/devabhikr/pro-draw) and trimmed so nothing of the drawing editor comes along. A fix made in ProDraw later has to be copied here by hand.

## Run it

```
npm install
npm run dev
```

Then open the link it prints. Other commands: `npm test` (tests), `npm run build` (the site in `dist/`), `npm run preview` (open the built site).

## Make a video

The page is a small video editor, like Filmora but with no keyframes: every block is a ready template that already has its animations, sounds and transitions.

- **Preview** (top): Play, pause and drag the time bar. Space plays and pauses.
- **Timeline** (bottom): one coloured block for the intro, each game round and the ending. Click a block to edit it, drag it to move it, click the strip to jump there. "+ Add block" adds an intro, a round or an ending after the block you picked.
- **Block settings** (left): for a round: easy, medium or hard, the timer, the pause before the answer, the number of questions, "Explain the answer" and "Dinko guesses (wrong)". Every block: "Hosts read it aloud" and "Music". The intro and ending: what Zubo and Dinko say, line by line (tap a name to switch who says it).
- **Question cards**: one card per question. Type the question and the options, then tap the right option: it turns green. Drop, paste or click to add a picture to the question or to an option. "Paste a list" (or pasting into a question) turns many questions into cards at once, from Google Sheets or Excel rows (question, A, B, C, D, answer, explanation) or from plain text with a * or ✓ on the right option or an "Answer: B" line. A card that is not finished is left out of the video and says what it needs.
- **Video settings** (top right): background colours or picture, music, language, each host's voice ("Make voices" makes them on this computer, free), and the hosts' parts.

Zubo (the smart penguin) and Dinko (the goofy baby dino) are simple stand-in drawings made of parts. Replace any part with your own PNG (all the same size, for example 400 × 400): body, eyes, closed eyes, 3 mouths (closed, half, open; picked by how loud the voice is), the arm (it turns around the shoulder point to wave) and the thumbs-up arm. Before voices are made, the hosts mime their lines at a guessed speed.

Export makes an MP4 (or WebM), 4K at 60 fps by default. Videos are saved in the browser; older quizzes made with the question sheet open as blocks.

### Style: tap a part to change its look

Every video starts with a 5-second **channel intro** (pop, paint splash or flying stars, with your channel name). Pick another style or delete the block; new videos remember your choice.

The **Style** tab (next to Content) changes how a video looks without touching its questions:

- **Tap a part on the preview** (question, answers, timer, picture, badges, title or the background) and its options open. **Drag** it to move it; sliders move it and size it, and "Back to its place" undoes that.
- **Library**: 12 box styles, 13 backgrounds (or your own picture), 8 timers and loaders, 12 fonts, 10 entrances, 8 text animations and 4 round title cards. Each section is its own small file in `src/quiz/look/`, so adding a style is adding one entry.
- **Presets** set a matching box, font, colours, timer and animations in one tap. "Save as my template" keeps your own look; "Use on every round" copies it to all rounds.
- **This block / Whole video**: style one round (so Easy, Medium and Hard can each look different) or the whole video.
- **Scene templates**: the 4-option game has four layouts (picture left, picture right, small picture with a grid, answers in a row).
- **Sounds**: swap or silence each game sound (whoosh, pop, tick, right, wrong…) from the sound gallery. Every sound is made in code for this app, or is our own music made from CC0 (public domain) recordings; the gallery says which.
- The fonts are Google Fonts under the SIL Open Font License, loaded from Google Fonts; videos wait for them before exporting.

The side panel's sections (Presets, Scene templates, Part, Whole block, Sounds; and Settings and Questions on the Content tab) fold away: tap a header to open it. One opens at a time, the closed ones say what is picked, and the panel remembers which one you had open. On a tall screen the timeline sits right under the preview.

The game template still owns the timing: a part's style only says how it looks and how it comes in.

### Scene and voice tracks

Under the blocks, the timeline has a **scenes** row (drag a question's right edge to give it more or less time to think, 2 to 30 seconds) and a **voices** row (when Zubo and Dinko talk; click one to jump there).

### Your own video, picture and sound

- **+ Add block → Your video / picture** puts your own video (MP4, WebM, MOV) or picture anywhere on the timeline: an ad, a promo, a clip, or a whole video of your own. It shows full screen, fitted (bars of a colour you pick) or filling the screen. A video lasts as long as the clip, less what you cut from its start and end, and keeps its own sound (volume, mute). A picture stays for the seconds you set. Background music and Zubo and Dinko in the corners are on/off.
- **On top: your picture or video** (in every block's panel) puts a picture or video in a box over that block, from a start time to an end time, coming in with any entrance from the style library. Drag it on the preview to move it; drag its yellow corner to resize it. A video's sound is in the mix.
- **Video settings → Your own sounds** adds a voice-over, an ad or any MP3/WAV/M4A, or records one with the microphone. It starts some seconds into a block (and moves with that block), or runs under the whole video. Trim, volume, fade in and out, music quieter under it, and quieter itself while the hosts talk. Drag it along the sound row under the timeline to move it.
- All of it is in the long-video export and in Shorts (a Short can start or end with one of your video blocks), with the sound mixed into the file.

Your files are kept in this browser, apart from the project (`src/quiz/media.ts`, IndexedDB `quiz-games-media`), so a big video doesn't slow down saving. On another device, or after the browser's data is cleared, a file shows "missing: add it again" until you add it back.

### Shorts

The switch at the top, **Long video / Shorts**, changes the whole editor. In Shorts the preview, every game's scenes, the intro, the ending and the export are built for a tall 9:16 page (1080 × 1920, exported 4K at 60 fps by default). Nothing is squeezed into the middle any more: each game has its own tall layout.

- **New** in Shorts starts a Short with one round and 2 questions, under a minute. Saved Shorts and long videos are kept in separate lists.
- In a long video, Export has **Make a Short**: pick a round and how many questions, and it opens as a new Short to change on its own.
- Older saved videos open as long videos.

### Pixel effects

Style has a **Pixel effects** section: pick an effect for the intro, the round card, the right answer, Dinko's wrong guess and the ending (confetti, a firework, a sparkle burst, falling stars, a puff of smoke, a comic POW!). They are off until you pick one. **Try pixel effects** fills in a set, and **Turn all off** clears it. Set them for the whole video, or for one block. They play in the preview, in Shorts and in the export, and the same moment always looks the same.

They come from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT). The copied code and its notices are in `src/quiz/vendor/pixelfx/`; the Patch Pixel font is not included.

### Your own pictures for clues

- **Emoji word**: each clue is its own box. Type an emoji or add a picture, and use 2 to 5 of them, mixed as you like. Older cards are split into one box per emoji when you open them.
- **Guess the animal**: each clue can be a line, a picture, or both.
- The other games already take a picture on each question, option or answer.

## Cup Shuffle (Instagram Reels)

A second page, `cup-shuffle.html` (the **Cup Shuffle** button at the top of the quiz studio), makes "find the ball" Reels: cups hide a ball, shuffle, and the viewer guesses where it is. It is its own page and folder, so the quiz games are not touched; it shares only the video export and the built-in sounds.

1. Pick a preset: **Easy** (3 cups), **Medium** (9 cups, rows and columns), **Hard** (25 cups, speed-up, a blackout, a fake lift), **Two targets** (gold and cyan), **Lights out** (3 blackouts).
2. Change the words, the colours, the cups and the hidden thing. **Background**: a plain gradient, any of the 13 backgrounds from the studio's style library (bubbles, space, ocean, hills…), or your own picture or GIF (with a Darken slider). A cup, the hidden thing and the background can be a PNG, JPG, WebP, SVG or animated GIF: it is fitted into its place by itself. Pictures are kept in the browser with the recipe.
3. Pick the moves. "My list" plays your moves in order; "Random mix" picks from the moves you tap (or all of them). **New shuffle** keeps every setting and makes a different shuffle. Speed: the Speed slider (0.5× to 3×), **Speed up after every move** (each move a little faster than the last, up to 4× by the last move) and a big speed-up at the end; they can be used together (capped so the cups stay followable). Twists: blackouts, fake lifts, 3-2-1, numbers on the cups.
4. Press **Export video**: 4K 60 fps by default (1080p and 720p too), 9:16, MP4 where the browser can, with the sound.

Each video is one **recipe** (a small JSON you can copy and paste). The moves: swap, multi swap, row slide, column slide, diagonal cross, mirror, circle, spiral, wave, chaos, blackout and fake lift.

The code is in `src/cupShuffle/`: `recipe.ts` (the settings, presets and the list of moves), `plan.ts` (works out every move and where each cup is at any time), `draw.ts` (draws a frame), `pictures.ts` (your pictures), `sound.ts` (effects and music), `main.ts` (the page). To add a move, add its name to `MOVES` in `recipe.ts` and write it in `plan.ts` next to the others.

## Where the code is

- `src/quiz/templates/` one file per block template: `intro.ts`, `gk4.ts` (4-option GK round), `outro.ts`. Each says how its block is timed (`build`) and drawn (`draw`). `index.ts` lists them.
- `src/quiz/draw/` drawing helpers shared by the templates (`kit.ts`) and the hosts (`hosts.ts`).
- `src/quiz/editor/` the editor's parts: `Timeline.tsx`, `BlockPanel.tsx`, `QuestionCards.tsx`, `StylePanel.tsx`, `MediaPanels.tsx` (your own files and sounds), `videoSync.ts` (keeps your videos on the right frame).
- `src/quiz/media.ts` keeps your own files; `src/quiz/templates/media.ts` and `src/quiz/draw/media.ts` draw them.
- `src/quiz/look/` the style library: `boxes.ts`, `backgrounds.ts`, `timers.ts`, `fonts.ts`, `motion.ts` (entrances, text animations), `cards.ts` (round title cards), `sounds.ts`, `presets.ts`, `effects.ts` (pixel effects); `active.ts` applies a look while a scene is drawn. `src/quiz/shorts.ts` cuts a Short from a long video; `src/quiz/templates/tall.ts` holds the tall-page spots, and `draw/kit.ts` `setPage()` switches the page size.
- `src/quiz/model.ts` (the project, blocks, cards, pasting a list), `timeline.ts` (lays the blocks out in time), `render.ts` (draws a frame), `talk.ts` (mouth movement), `mascot.ts`, `sound.ts` (voices, effects, music), `storage.ts`, `QuizApp.tsx` (the page).
- `src/services/` copied from ProDraw: `story/` free voices (English, Hindi), `video/` MP4 and WebM export with sound, `audio/` built-in sound effects.
- `public/sounds/music/` background music (made from CC0 instrument recordings).

## Hidden Object (Instagram Reels)

Another page, `hidden-object.html` (the **Hidden Object** button at the top of the quiz studio), makes "find the hidden thing" Reels: first the thing to find shows big (a small banana, a monkey, a letter, your own picture), then a busy picture full of other things with it hidden somewhere, a countdown with "HURRY!" near the end, then the camera zooms in on it, circles it and names its place ("C4") so viewers can comment. Its own page and folder (`src/hiddenObject/`); it reuses Cup Shuffle's page styles, picture loader, sounds and the studio backgrounds, and changes neither the quiz games nor the other Reel makers.

1. Pick a preset: **Easy** (30 to 48 things, a big target), **Medium** (80 to 110, a bit smaller and turned), **Hard** (170 to 230 with look-alikes, 5×5 grid), **Find all 3** (three hide in each picture), **Camouflage** (same colours and shapes: a frog among greens, a yellow star among yellow shapes), **Letters & numbers** (Q among O, 8 among B, W among M).
2. Each **round**: the thing to find (an emoji, letter or word; a shape in a colour; or one of your pictures) and its name, how many hide (1 to 5), its size next to the others, what fills the picture (ready lists, your own list, shapes, or your pictures), how many things (10 to 400), how much they are turned, **Camouflage** (mixes in look-alikes, with suggestions for common targets), seconds it is shown first, seconds to find it and a label. Up, Down, Copy, Delete, and **+ Add a round** (a bit harder than the last).
3. **My pictures** (up to 16 PNG, JPG, WebP, SVG or GIF): hide one of them, fill the picture with the rest. **Board**: its colour, or your own busy picture (a drawing or photo) to hide things in; the grid for the answers (2 to 8 columns and rows), letters and numbers round it, faint grid lines while viewers look.
4. Words, colours, background (plain, the 13 studio backgrounds, or your own picture or GIF), zoom at the answer, things swaying, sound effects and music. **New hiding places** keeps every setting and makes a new picture.
5. Press **Export video**: 4K 60 fps by default (1080p and 720p too), 9:16, with the sound. Where each target hides is listed under the preview.

The code: `recipe.ts` (settings, presets, ready lists and look-alikes), `plan.ts` (timing, where every thing goes and where the targets hide, and the camera at the answer), `draw.ts` (draws a frame), `store.ts` (your pictures, kept in the browser), `main.ts` (the page).

## Add a game

Each quiz format (true or false, A vs B, guess the animal, odd one out, emoji guess…) is its own template file.

1. Add its block type (with its own settings) to `Block` and its id to `TemplateId` in `src/quiz/model.ts`.
2. Copy `src/quiz/templates/gk4.ts` to a new file and change `build` (what happens when) and `draw` (how it looks).
3. Add it to `TEMPLATES` in `src/quiz/templates/index.ts`; it then shows in "+ Add block". Give it a settings and content panel in `src/quiz/editor/BlockPanel.tsx`.
4. Add tests to `src/quiz/quiz.test.ts`.

## Put it online (GitHub Pages)

Every push to `main` runs the tests, builds the site and puts it on the `gh-pages` branch (`.github/workflows/deploy.yml`). The first time only, turn Pages on: repo **Settings** → **Pages** → Source **Deploy from a branch** → branch **gh-pages**, folder **/ (root)** → **Save**.
