# Reminis

<img src="docs/logo.png" alt="Reminis logo: a quill in an ink bottle" width="420">

*Your digital companion.*

A private diary that runs on your own computer and opens in your browser. No accounts, no cloud.

## What you can do

- Write on dated pages, or start from a template
- Go back to any earlier version of a page
- Add photos, stickers, drawings and voice notes
- Turn voice notes into text in Tamil, Telugu, Kannada, Malayalam and English, and translate them
- Keep several journals, including fitness, diet and study trackers with goals and streaks
- Find old pages by date, mood, tag or search
- Choose from 36 themes, then change the fonts, colours and layout

## Put it on your desktop

For Windows 10 or 11, 64-bit.

1. Install [Node.js](https://nodejs.org) 22.13 or newer.
2. On the [GitHub page](https://github.com/adi-97/reminis-digital-journal), choose **Code → Download ZIP**, then right-click the file and choose **Extract All**.
3. Open the extracted folder, the one with `package.json` in it. Click the address bar, type `cmd` and press Enter.
4. Run these one at a time. The second is only for turning speech into text, and downloads about 80 MB.

   ```bash
   npm install
   npm run speech
   npm run exe
   ```

5. Open `release\Reminis` and double-click `Reminis.exe`.
6. For a desktop icon, right-click `Reminis.exe` and choose **Show more options → Send to → Desktop (create shortcut)**.

Your pages are saved inside these folders, so don't delete them.

## Run it from a terminal

This works on any system with [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run build
npm start
```

Open <http://localhost:3001>. Press `Ctrl+C` in the terminal to stop.

## Windows app

`npm run exe` makes `release/Reminis/Reminis.exe`, which opens the diary without a terminal. To stop it, right-click its icon by the clock and choose **Quit**.

- To update it, quit it first, then run `npm run exe` again. Your pages stay.
- Keep `Reminis.exe` and the files beside it together.
- It uses the journal in `data/`, if there is one. The folder is named in `data-folder.txt`.
- To give the app to someone else, copy the folder without `data-folder.txt` and `data`. They don't need Node.js.

## Voice notes

To turn speech into text, run this once. It downloads about 80 MB, then works offline.

```bash
npm run speech
```

- **Write it out** puts the words under the recording. Expect some mistakes.
- **Spoken in** can work out the language for you. Pick it yourself if it guesses wrong, which is likelier with very short notes.
- **Translate** needs Chrome 138 or newer on a computer. Chrome downloads the languages the first time.

| Language | Write it out | Translate |
| --- | --- | --- |
| Tamil, Telugu, Kannada | Yes | To and from English |
| Malayalam | Yes | Not yet, because Chrome doesn't support it |
| English | Yes | To Tamil, Telugu or Kannada |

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
