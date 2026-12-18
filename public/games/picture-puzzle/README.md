# Build the Picture (ABC picture puzzle)

A small touch game for little kids: pick a letter, drag the 4 pieces into the 2x2 board to build the picture card ("A is for Apple"), the monkey cheers, then pop balloons for stars.

- Open `index.html` (after a deploy: https://devabhikr.github.io/quiz-games/games/picture-puzzle/). No build step, plain HTML, CSS and JS.
- Letters in this first version: A (Apple), B (Ball), C (Cat). To add one, draw its picture in `PIC` and add a line to `ITEMS` in `game.js`.
- The monkey poses in `monkey/` are SVGs made from our own monkey rig (front view): idle, blink, talk, talk2, point, wave, cheer, clapOpen, clapShut.
- Works on phones held either way: the stage is 1280x720 on its side and 720x1280 upright, scaled to fit. The corner button goes full screen (and turns the phone sideways where the phone allows it).
- Sounds are made in code; the monkey's voice is the browser's own English voice. The sound button turns both off.
- Pieces snap only into their own place; a wrong place sends the piece back with a "boing". While a piece is held, its place glows.
