# Reminis

<img src="docs/logo.png" alt="Reminis logo: a quill in an ink bottle" width="420">

*Your digital companion.*

A private diary that runs on your own computer and opens in your browser. No accounts, no cloud.

## What you can do

- Write on dated pages, or start from a template
- Go back to any earlier version of a page
- Add photos, stickers, drawings and voice notes
- Turn voice notes into text, and translate them between Tamil and English
- Keep several journals, including fitness, diet and study trackers with goals and streaks
- Find old pages by date, mood, tag or search
- Choose from 36 themes, then change the fonts, colours and layout

## Start

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run build
npm start
```

Open <http://localhost:3001>. Press `Ctrl+C` in the terminal to stop.

## Voice notes

To turn speech into text, run this once. It downloads about 75 MB, then works offline.

```bash
npm run speech
```

- **Write it out** puts the words under the recording. Expect some mistakes, especially in Tamil.
- **Translate** needs Chrome 138 or newer on a computer. Chrome downloads the languages the first time.

Both run on your computer, so your recordings and words stay private.

## Your data

Everything is saved in the `data/` folder.

- **Back up regularly** from the Backup tab. Themes and your own stickers are kept in the browser, so they aren't included.
- **Pages are not encrypted.** Anyone who can open the folder can read them.

## Problems

- **"The journal server is not answering":** run `npm start` again.
- **The port is in use:** close the other program, or set the `PORT` environment variable to another number.
- **The microphone is blocked:** allow it in your browser's site settings.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app at <http://localhost:5173> and reloads when the code changes |
| `npm run typecheck` | Checks the types |
| `npm test` | Runs the unit and server tests |
| `npm run test:app` | Builds, then tests the app in Chrome |

`npm run dev` opens your real journal. Set `JOURNAL_DATA_DIR` to another folder to try things out safely.

## Credits

Speech to text uses [TinyASR](https://github.com/dkaraush/tinyasr) (Apache 2.0) and the Silero voice detector.
