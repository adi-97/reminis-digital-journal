import { useRef, useState } from 'react'
import { LONGEST_WORDS, WORD_ARTS, WORD_STICKERS, type WordArt } from './wordStickers'

/** Files in public/stickers. Saved pages point to them, so one may be redrawn but never renamed or removed. */
const ANIMATED: [file: string, name: string, emoji: string][] = [
  ['heart', 'Beating heart', '💖'],
  ['star', 'Twinkling star', '🌟'],
  ['sun', 'Smiling sun', '🌞'],
  ['moon', 'Sleepy moon', '🌙'],
  ['rain', 'Rain cloud', '🌧️'],
  ['rainbow', 'Rainbow', '🌈'],
  ['cat', 'Happy cat', '🐱'],
  ['butterfly', 'Butterfly', '🦋'],
  ['ghost', 'Floating ghost', '👻'],
  ['flower', 'Swaying flower', '🌼'],
  ['fire', 'Flame', '🔥'],
  ['coffee', 'Hot coffee', '☕'],
  ['cake', 'Birthday cake', '🎂'],
  ['balloon', 'Balloon', '🎈'],
  ['confetti', 'Confetti', '🎉'],
  ['rocket', 'Rocket', '🚀'],
  ['music', 'Music notes', '🎵'],
  ['camera', 'Camera flash', '📸']
]

const EMOJIS: [name: string, emojis: string][] = [
  ['Feelings', '😀 😂 🥹 🥰 😍 😎 🤔 😴 🥱 🙃 😬 😤 😢 😭 😡 🤯 🥳 🫠 🤒 😇 ❤️ 🤍 💔 🔥 ✨ 💯'],
  ['People', '👍 👎 👏 🙏 💪 🤝 ✌️ 🤞 👋 🫶 👀 🙌 🧘 🏃 💃 👨‍👩‍👧 👶 👵'],
  ['Nature', '🌸 🌻 🍄 🌿 🍁 🌈 🌙 ⭐ ☀️ 🌧️ ❄️ 🌊 🐱 🐶 🦊 🐻 🐸 🦋 🐝 🦉 🐢 🦄 🐧 🐘'],
  ['Food', '🍓 🍉 🥭 🍌 🍰 🍩 🍦 🍕 🍜 🍛 🍚 🥘 🍿 🥐 🍵 ☕ 🧋 🥤'],
  ['Life', '🎉 🎂 🎁 ✈️ 🏖️ 🏕️ 🚗 🚲 🎬 🎧 📚 🎨 🏆 ⚽ 🏏 🎮 💼 💻 🏠 💌 💰 ⏰ ✅ ❌']
]
const MINE = 'journal-stickers'

function mine(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MINE) ?? '[]')
    return Array.isArray(saved) ? saved.filter((s): s is string => typeof s === 'string') : []
  } catch {
    return []
  }
}

interface Props {
  onPick: (sticker: { emoji?: string; src?: string; art?: WordArt }) => void
  /** Stores a picture and returns its address, or null if it could not be used. */
  onUpload: (file: File) => Promise<string | null>
}

export function StickerPicker({ onPick, onUpload }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState(mine)
  const [words, setWords] = useState('')
  const typed = words.trim()

  const upload = async (file: File) => {
    const src = await onUpload(file)
    if (!src) return
    const next = [src, ...own.filter((s) => s !== src)].slice(0, 24)
    setOwn(next)
    try {
      localStorage.setItem(MINE, JSON.stringify(next))
    } catch {
      // The sticker is still added to the page.
    }
    onPick({ src })
  }

  return (
    <div className="sticker-picker" role="group" aria-label="Stickers">
      <p className="section-label">Animated</p>
      <div className="sticker-row">
        {ANIMATED.map(([file, name, emoji]) => (
          <button
            key={file}
            type="button"
            className="sticker-choice animated"
            title={name}
            aria-label={name}
            onClick={() => onPick({ emoji, src: `/stickers/${file}.svg` })}
          >
            <img src={`/stickers/${file}.svg`} alt="" />
          </button>
        ))}
      </div>
      <p className="section-label">Words</p>
      <label className="word-maker">
        Write your own
        <input
          className="field-input"
          value={words}
          maxLength={LONGEST_WORDS}
          placeholder="Type a few words, then pick a style"
          onChange={(event) => setWords(event.target.value)}
        />
      </label>
      {typed && (
        <div className="sticker-row word-row" role="group" aria-label="Your words">
          {(Object.keys(WORD_ARTS) as WordArt[]).map((art) => (
            <button key={art} type="button" className="word-choice" title={WORD_ARTS[art]} aria-label={`${typed}: ${WORD_ARTS[art]}`} onClick={() => onPick({ emoji: typed, art })}>
              <span className={`sticker words word-${art}`}><span>{typed}</span></span>
            </button>
          ))}
        </div>
      )}
      <div className="sticker-row word-row">
        {WORD_STICKERS.map(([text, art]) => (
          <button key={text} type="button" className="word-choice" onClick={() => onPick({ emoji: text, art })}>
            <span className={`sticker words word-${art}`}><span>{text}</span></span>
          </button>
        ))}
      </div>
      <p className="section-label">My stickers</p>
      <div className="sticker-row">
        <button type="button" className="btn-soft" onClick={() => input.current?.click()}>
          Add a picture
        </button>
        {own.map((src) => (
          <button key={src} type="button" className="sticker-choice" aria-label="My sticker" onClick={() => onPick({ src })}>
            <img src={src} alt="" onError={() => setOwn((all) => all.filter((s) => s !== src))} />
          </button>
        ))}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          aria-label="Sticker picture"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void upload(file)
          }}
        />
      </div>
    </div>
  )
}

/** Emojis go into the writing as ordinary characters. */
export function EmojiPicker({ label = 'Emojis', onPick }: { label?: string; onPick: (emoji: string) => void }) {
  return (
    <div className="sticker-picker" role="group" aria-label={label}>
      {EMOJIS.map(([name, emojis]) => (
        <div key={name}>
          <p className="section-label">{name}</p>
          <div className="sticker-row">
            {emojis.split(' ').map((emoji) => (
              <button key={emoji} type="button" className="sticker-choice" onClick={() => onPick(emoji)}>
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
