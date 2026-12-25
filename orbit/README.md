# Orbit Tuesdays

A ready-made game night for a quiet Tuesday in a café, bar or kitchen. One person runs it from a phone or laptop: Orbit shows the questions, runs the clock and keeps the scores.

**This is a test version.** Nothing takes payment, messages anyone or leaves the device. The $25 price is a guess to test, and no real room has played a night yet, so the timings are guesses too.

## Run it
Open `index.html`. There is nothing to install or build.

## What's here
- `rules.js`: dates, scoring, ties, the invite, the report and the money sums. The price and limits are in `CONFIG` at the top.
- `nights.js`: four complete nights, 16 questions and a tie-break each. Every fact links to the page it was checked against.
- `app.js`, `app.css`: the screens.
- `fonts/`: Bagel Fat One and Onest, with their licences.

## Test it
```
node --test orbit/test/rules.test.mjs
node orbit/test/app.e2e.mjs
```
The second one needs Playwright. It plays a full night on a phone, then steps through every screen of all four nights at TV size and on a 320px phone.

## Before anyone pays
Real payments need an adult account holder, terms and refunds. Try it with one real room first.
