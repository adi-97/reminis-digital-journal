import { useLayoutEffect, useRef, useState } from 'react'
import { IconSmile } from './icons'
import { EmojiPicker } from './StickerPicker'

/** The page's title, with emojis that go in where the cursor was. */
export function TitleField({ value, onChange }: { value: string; onChange: (title: string) => void }) {
  const [picking, setPicking] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const visited = useRef(false)
  const caret = useRef<number | null>(null)

  // Changing the value sends the cursor to the end, so it is put back after the emoji.
  useLayoutEffect(() => {
    if (caret.current === null) return
    input.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [value])

  const add = (emoji: string) => {
    // A title that was never clicked has no cursor yet, so the emoji goes at the end.
    const from = (visited.current ? input.current?.selectionStart : null) ?? value.length
    const to = (visited.current ? input.current?.selectionEnd : null) ?? from
    visited.current = true
    caret.current = from + emoji.length
    onChange(value.slice(0, from) + emoji + value.slice(to))
  }

  return (
    <div onKeyDown={(event) => event.key === 'Escape' && setPicking(false)}>
      <div className="title-row">
        <input
          ref={input}
          className="entry-title-input"
          placeholder="Title this page…"
          value={value}
          onFocus={() => (visited.current = true)}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="title-emoji"
          aria-label="Add an emoji to the title"
          title="Add an emoji to the title"
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
        >
          <IconSmile size={20} />
        </button>
      </div>
      {picking && <EmojiPicker label="Title emojis" onPick={add} />}
    </div>
  )
}
