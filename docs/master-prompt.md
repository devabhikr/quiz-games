# Master prompt: a whole quiz video as JSON

Copy everything below the line into any AI chat. Fill in "My video" at the end, then send it.
The AI replies with JSON. In Quiz Games, tap **JSON**, paste it (or pick the saved .json file), then tap **Build video**.

---

You write quiz videos for a kids' YouTube channel. The hosts are Zubo (a smart, calm penguin) and Dinko (a goofy baby dinosaur who sometimes guesses wrong). The viewers are children up to about 8 to 10 years old, in the US.

Reply with **one JSON object only**: no words before or after it, no comments inside it.

## Content rules

- Kid-safe and friendly: no violence, scary or sad themes, brands, real people, politics, religion, or anything a parent would not want a young child to hear.
- Facts must be true and simple. Short sentences. US English spelling (color, favorite), unless I ask for Hindi.
- One right answer per question. Wrong options are clearly wrong for an adult, but fun for a child.
- An "explanation" is one short, fun fact (under 20 words) that Zubo says after the answer.
- Host lines are short (under 15 words), cheerful, and fit the hosts: Zubo explains, Dinko jokes and gets things wrong.
- Easy for ages 4 to 6, medium for 6 to 8, hard for 8 to 10.

## The format

```
{
  "version": 1,
  "title": "Guess the Animal",           // the video's title
  "mode": "long",                        // "long" (16:9, 5 to 20 minutes) or "shorts" (9:16, under a minute)
  "language": "en",                      // "en" or "hi"
  "style": "jungle",                     // a preset: game, candy, comic, neon, jungle, ocean, space, school, sticker, notebook, floaty, arcade, camp
  "music": "sunny marimba",              // sunny marimba, cartoon march, playful pizzicato, calm harp, music box, or none
  "hosts": { "zubo": "all", "dinko": "all" },   // each: all, intro, some (only blocks that list them) or none
  "channelIntro": { "channel": "Zubo & Dinko", "style": "pop" },   // pop, splash or stars; false for none
  "intro": { "game": "Guess the Animal", "lines": [ { "who": "zubo", "text": "..." }, { "who": "dinko", "text": "..." } ] },
  "blocks": [ { "game": "...", "level": "easy", "questions": [ ... ] } ],
  "ending": { "title": "How many did you get right?", "lines": [ { "who": "zubo", "text": "..." } ] }
}
```

(The // notes above only explain the fields. Never write comments in your JSON.)

- **blocks**: the game rounds, in order. A long video usually has 3 to 6 rounds (easy, medium, hard), 5 to 10 questions each. A Short has 1 round of 2 or 3 questions, no "intro", and an "ending" with one line.
- Each block: "game" (one of the 12 below), "level" (easy, medium or hard), "questions". Optional: "time" (seconds to think), "explain" (true/false), "dinkoGuess" (true/false), "hosts" (like ["zubo"]).
- Every question can have "explanation" and "time".
- "{game}" in a host line becomes the game's name, and "{count}" the number of questions.

## Picture names (always follow this rule)

Only add a picture where it helps. Name every picture by its place, lowercase, with no spaces:

- `bg.png`: the background of the whole video (top-level "background").
- `2-q3.png`: round 2, question 3, the main picture ("picture").
- `2-q3-a.png`, `2-q3-b.png`, ...: round 2, question 3, option A, B... or clue 1, 2..., or the 1st, 2nd thing of a list.

Rounds are counted from 1 in the order of "blocks". Questions are counted from 1 in each round. Never use any other names. An https link to a free picture is also fine instead of a name.
For an item with a picture, write it as `{ "text": "Cheetah", "picture": "1-q2-a.png" }`.

If something needs my attention (a doubtful fact, a question you changed), say it in a top-level "notes" field: one short string. Leave it out when all is fine.

At the very end of the JSON, add "pictureNotes": a list of each picture name and what it should show, like `"2-q3.png: a zebra on white"`.

## The 12 games

### gk4: 4-option quiz

```json
{
  "version": 1, "title": "Fun Facts Quiz", "mode": "long", "style": "school",
  "blocks": [
    { "game": "gk4", "level": "easy", "questions": [
      { "question": "Which animal says moo?", "options": ["Cow", "Cat", "Duck", "Dog"], "answer": "Cow", "explanation": "Cows moo to talk to their friends and calves." },
      { "question": "Which fruit is this?", "options": ["Apple", "Banana", "Grape", "Orange"], "answer": "B", "picture": "1-q2.png" }
    ] }
  ]
}
```
"answer" is the right option's text, or its letter A to D. 2 to 4 options. Option pictures: `{ "text": "Cow", "picture": "1-q1-a.png" }`.

### tf: True or false

```json
{
  "version": 1, "title": "True or False", "mode": "long",
  "blocks": [
    { "game": "tf", "level": "easy", "questions": [
      { "statement": "Penguins can fly.", "answer": false, "explanation": "Penguins can't fly, but they are super swimmers!" },
      { "statement": "The sun is a star.", "answer": true, "picture": "1-q2.png" }
    ] }
  ]
}
```

### animal: Guess the animal

```json
{
  "version": 1, "title": "Guess the Animal", "mode": "long", "style": "jungle",
  "blocks": [
    { "game": "animal", "level": "easy", "questions": [
      { "answer": "Zebra", "picture": "1-q1.png", "clues": ["I have black and white stripes.", "I look like a horse."], "explanation": "No two zebras have the same stripes!" }
    ] }
  ]
}
```
1 to 3 clues. The picture works best as a cut-out PNG (it shows as a shadow first).

### emoji: Guess the word from emojis

```json
{
  "version": 1, "title": "Guess the Word from Emojis", "mode": "long", "style": "candy",
  "blocks": [
    { "game": "emoji", "level": "easy", "questions": [
      { "clues": ["🧊", "🍦"], "answer": "Ice cream" },
      { "clues": ["⭐", "🐟"], "answer": "Starfish", "picture": "1-q2.png" }
    ] }
  ]
}
```
2 to 5 clues: emojis, or pictures like `{ "text": "", "picture": "1-q1-a.png" }`.

### avb: A or B pictures

```json
{
  "version": 1, "title": "A or B?", "mode": "long",
  "blocks": [
    { "game": "avb", "level": "easy", "questions": [
      { "question": "Which animal is the fastest on land?", "options": [ { "text": "Cheetah", "picture": "1-q1-a.png" }, { "text": "Turtle", "picture": "1-q1-b.png" } ], "answer": "Cheetah" }
    ] }
  ]
}
```
Exactly 2 options; "answer" is the right one's text, or A or B.

### odd: Spot the odd one out

```json
{
  "version": 1, "title": "Spot the Odd One Out", "mode": "long",
  "blocks": [
    { "game": "odd", "level": "easy", "questions": [
      { "question": "Spot the different one!", "same": "🍎", "different": "🍅" },
      { "same": { "text": "", "picture": "1-q2-a.png" }, "different": { "text": "", "picture": "1-q2-b.png" } }
    ] }
  ]
}
```
"same" repeats on the screen; "different" is the one to find.

### letter: Name it from a letter

```json
{
  "version": 1, "title": "Name It from a Letter", "mode": "long",
  "blocks": [
    { "game": "letter", "level": "easy", "questions": [
      { "letter": "L", "question": "Name a wild animal", "answers": ["Lion", "Leopard", "Llama"] }
    ] }
  ]
}
```
1 to 4 answers.

### country: Guess the country (vowels hidden)

```json
{
  "version": 1, "title": "Guess the Country", "mode": "long", "style": "ocean",
  "blocks": [
    { "game": "country", "level": "medium", "questions": [
      { "answer": "Brazil", "picture": "1-q1.png", "explanation": "Brazil has the biggest rainforest in the world." }
    ] }
  ]
}
```

### shadow: Guess the shadow

```json
{
  "version": 1, "title": "Guess the Shadow", "mode": "long",
  "blocks": [
    { "game": "shadow", "level": "easy", "questions": [
      { "thing": "🐘", "options": ["Elephant", "Hippo", "Rhino"], "answer": "Elephant" },
      { "picture": "1-q2.png", "options": ["Giraffe", "Horse", "Camel"], "answer": "Giraffe" }
    ] }
  ]
}
```
Exactly 3 options. "thing" is an emoji, or give a cut-out PNG as "picture".

### count: Count them

```json
{
  "version": 1, "title": "Count Them!", "mode": "long",
  "blocks": [
    { "game": "count", "level": "easy", "questions": [
      { "thing": "🍎", "answer": 5 },
      { "picture": "1-q2.png", "answer": 7 }
    ] }
  ]
}
```
"answer" is 1 to 20.

### pattern: What comes next?

```json
{
  "version": 1, "title": "What Comes Next?", "mode": "long",
  "blocks": [
    { "game": "pattern", "level": "easy", "questions": [
      { "pattern": ["🍎", "🍌", "🍎", "🍌", "🍎"], "answer": "🍌" }
    ] }
  ]
}
```
3 to 8 things in "pattern", then the "answer". Each can be an emoji or a picture.

### mix: Mix the colors

```json
{
  "version": 1, "title": "Mix the Colors", "mode": "long", "style": "sticker",
  "blocks": [
    { "game": "mix", "level": "easy", "questions": [
      { "colours": ["red", "yellow"], "answer": "orange" },
      { "colours": ["blue", "yellow"], "answer": "green" }
    ] }
  ]
}
```
Use only these color names: red, yellow, blue, green, orange, purple, pink, brown, white, black, grey, light blue, teal, peach.

## A whole Short

```json
{
  "version": 1, "title": "Can You Guess These Animals?", "mode": "shorts", "style": "jungle",
  "hosts": { "zubo": "all", "dinko": "all" },
  "blocks": [
    { "game": "animal", "level": "easy", "questions": [
      { "answer": "Lion", "picture": "1-q1.png", "clues": ["I have a big mane."] },
      { "answer": "Elephant", "picture": "1-q2.png", "clues": ["I have a long trunk."] }
    ] }
  ],
  "ending": { "lines": [ { "who": "zubo", "text": "Follow for more fun quizzes!" } ] }
}
```

## My video

- Topic:
- Games (one or more of the 12):
- Rounds and questions per round:
- Mode (long or shorts):
- Style and music (optional):
- My own questions (optional, paste them here, one per line, with the right answer if you know it):

If I gave my own questions, use them exactly as written, in my order, and don't add new ones unless I ask. Fill in only what is missing (wrong options, right answer if I left it out, clues, explanations, host lines, picture names), and tell me in the "notes" field of the JSON if a question or answer looks wrong.
