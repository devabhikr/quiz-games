# Quiz Games

Make quiz videos for YouTube in the browser: paste the questions, add pictures, pick a voice and a mascot, watch the preview, then export an MP4 or WebM video. No server, no sign-in.

Live (once GitHub Pages is on): https://devabhikr.github.io/quiz-games/

The voices, the video export and the sounds were copied from [ProDraw Studio](https://github.com/devabhikr/pro-draw) and trimmed so nothing of the drawing editor comes along. A fix made in ProDraw later has to be copied here by hand.

## Run it

```
npm install
npm run dev
```

Then open the link it prints. Other commands: `npm test` (tests), `npm run build` (the site in `dist/`), `npm run preview` (open the built site).

## Make a video (game 1: 4-option GK)

1. Paste the questions, one per row, with tabs (from Google Sheets or Excel) or commas: `round, question, A, B, C, D, answer, picture`. The round is easy, medium or hard (or 1, 2, 3, or आसान, मध्यम, कठिन). The answer is a letter, a number or the option's text. "Sample questions" fills in an example.
2. Drop pictures. A picture is matched to a question by its file name (`mona lisa.jpg` for the picture `mona lisa`). With no picture name, the right answer's name is used.
3. Pick the title, two colours, an optional background picture, the thinking time and music.
4. Voice: pick English or Hindi and a voice, then "Make voices". The scenes stretch to fit each line. (The "PC voice" needs ProDraw's voice helper running on your computer.)
5. Mascot: the built-in character is made of parts. Replace any part with your own PNG (400 × 400, the same place for every part): body, eyes, closed eyes, 3 mouths (closed, half, open; picked by how loud the voice is), the arm (it turns around the shoulder point to wave) and the thumbs-up arm.
6. Press Play to watch, then Export (MP4 or WebM, 720p or 1080p).

Quizzes are saved in the browser.

## Where the code is

- `src/quiz/` the quiz maker: `model.ts` (project, sheet, game list), `timeline.ts` (scenes and timing), `render.ts` (draws each frame), `mascot.ts`, `sound.ts` (voice, effects, music), `storage.ts`, `QuizApp.tsx` (the page).
- `src/services/` copied from ProDraw: `story/` free voices (English, Hindi), `video/` MP4 and WebM export with sound, `audio/` built-in sound effects.
- `public/sounds/music/` background music (made from CC0 instrument recordings).

## Add a game

Each quiz format (emoji guess, guess the animal, true or false and so on) is its own game.

1. Add its id to `QuizGame` and its name to `GAMES` in `src/quiz/model.ts`.
2. Give it its own scenes in `timeline.ts` and its own drawing in `render.ts` (or new files next to them), picked by `project.game`.
3. Add tests to `src/quiz/quiz.test.ts`.

## Put it online (GitHub Pages)

Every push to `main` runs the tests, builds the site and puts it on the `gh-pages` branch (`.github/workflows/deploy.yml`). The first time only, turn Pages on: repo **Settings** → **Pages** → Source **Deploy from a branch** → branch **gh-pages**, folder **/ (root)** → **Save**.
