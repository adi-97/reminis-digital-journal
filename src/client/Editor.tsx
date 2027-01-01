import { useEffect, useRef, useState } from 'react'
import { EditorContent, isNodeSelection, useEditor, type UseEditorOptions } from '@tiptap/react'
import { Selection } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { DRAWING } from '../shared/doc'
import { INDIAN_LANGUAGES, languageOf, SPEECH_LANGUAGES, wordsToParagraphs, type IndianLanguage, type SpeechLanguage, type SpokenChoice } from '../shared/speech'
import type { DocNode } from '../shared/types'
import { api, errorText } from './api'
import { DrawingCanvas } from './DrawingCanvas'
import { Said, Sticker, Translation, VoiceNote } from './nodes'
import { SECTIONS } from './sections'
import { savedLanguage, savedTarget, saveLanguage, saveTarget, transcribe } from './speech'
import { EmojiPicker, StickerPicker } from './StickerPicker'
import { translate } from './translate'
import { VoiceRecorder } from './VoiceRecorder'
import {
  IconBold,
  IconBrush,
  IconCheckList,
  IconHeading,
  IconItalic,
  IconList,
  IconPhoto,
  IconQuote,
  IconSmile,
  IconSticker,
  IconTemplate,
  IconTrash
} from './icons'

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_PHOTO_BYTES = 10 * 1024 * 1024

function validatePhoto(file: File): string | null {
  if (!ALLOWED_TYPES.has(file.type)) {
    return 'Only JPEG, PNG, and WebP photos are supported.'
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return 'That photo is larger than 10 MB.'
  }
  return null
}

interface EditorProps {
  content: DocNode
  editable?: boolean
  placeholder?: string
  onChange?: (doc: DocNode) => void
  /** True while a recording, drawing or upload would be lost by leaving the page. Must be stable. */
  onBusy?: (busy: boolean) => void
}

export function JournalEditor({
  content,
  editable = true,
  placeholder = 'Begin writing on this page…',
  onChange,
  onBusy
}: EditorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [adding, setAdding] = useState<'stickers' | 'emojis' | 'sections' | null>(null)
  // The address is an earlier drawing being carried on with.
  const [drawing, setDrawing] = useState<{ from: string | null } | null>(null)
  const [language, setLanguage] = useState(savedLanguage)
  const [target, setTarget] = useState(savedTarget)
  const [listening, setListening] = useState<{ label: string; stop: () => void } | null>(null)
  // What the last voice note became, so it can be heard again in the other language.
  const [written, setWritten] = useState<{ src: string; language: SpeechLanguage; paragraphs: DocNode[] } | null>(null)
  const stopListening = useRef<(() => void) | null>(null)
  const listeningTo = useRef('')
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const insertPhotoFile = useRef<(file: File) => Promise<void>>(async () => {})

  // Made once. Fresh options on each render would be applied to the live editor and undo the writer's selection.
  const [options] = useState<UseEditorOptions>(() => ({
    extensions: [
      StarterKit,
      Image.configure({ allowBase64: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Sticker,
      VoiceNote,
      Said,
      Translation,
      Placeholder.configure({ placeholder })
    ],
    content,
    editable,
    // Keeps the toolbar in step with the cursor.
    shouldRerenderOnTransaction: true,
    onUpdate({ editor: e, transaction }) {
      // The editor adds an empty last line by itself after a quote or list. Opening a page must not count as writing.
      if (!transaction.docChanged) return
      onChangeRef.current?.(e.getJSON() as DocNode)
    },
    editorProps: {
      attributes: {
        class: 'tiptap-doc',
        spellcheck: 'true'
      },
      handlePaste(view, event) {
        if (!view.editable) return false
        const items = Array.from(event.clipboardData?.items ?? [])
        const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'))
        if (!imageItem) return false
        const file = imageItem.getAsFile()
        if (!file) return false
        event.preventDefault()
        void insertPhotoFile.current(file)
        return true
      },
      handleDrop(view, event, _slice, moved) {
        if (!view.editable || moved) return false
        const files = Array.from(event.dataTransfer?.files ?? [])
        const imageFile = files.find((f) => f.type.startsWith('image/'))
        if (!imageFile) return false
        event.preventDefault()
        void insertPhotoFile.current(imageFile)
        return true
      }
    }
  }))
  const editor = useEditor(options)

  useEffect(() => {
    if (!editor) return
    editor.setEditable(editable)
  }, [editor, editable])

  useEffect(() => () => stopListening.current?.(), [])

  const busy = uploading || recording || drawing !== null || listening !== null
  useEffect(() => {
    onBusy?.(busy)
    return () => onBusy?.(false)
  }, [busy, onBusy])

  /** Adds after the cursor or selection, so nothing already on the page is replaced. */
  const insert = (node: DocNode) => {
    if (!editor || editor.isDestroyed) return
    const { to, $to } = editor.state.selection
    const inline = node.type === 'sticker'
    const inText = $to.parent.inlineContent
    const content = inline ? (inText ? node : { type: 'paragraph', content: [node] }) : [node, { type: 'paragraph' }]
    editor.chain().focus().insertContentAt(to, content).run()
  }

  /** Goes below the block being written in, or takes the place of an empty line, ready to be filled in. */
  const addSection = ({ name, body }: (typeof SECTIONS)[number]) => {
    if (!editor || editor.isDestroyed) return
    const { $to, to } = editor.state.selection
    const emptyLine = $to.depth === 1 && $to.parent.type.name === 'paragraph' && !$to.parent.content.size
    const at = $to.depth ? $to.after(1) : to
    const start = emptyLine ? $to.before(1) : at
    const heading: DocNode = { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: name }] }
    editor
      .chain()
      .focus()
      .insertContentAt({ from: start, to: at }, [heading, ...body, { type: 'paragraph' }])
      .command(({ tr }) => {
        // The heading takes its letters and two edges.
        tr.setSelection(Selection.near(tr.doc.resolve(start + name.length + 2)))
        return true
      })
      .scrollIntoView()
      .run()
    // The focus above waits a frame, which would lose a letter typed at once.
    editor.view.focus()
    setAdding(null)
  }

  const uploadPhoto = async (file: File): Promise<string | null> => {
    const problem = validatePhoto(file)
    setPhotoError(problem)
    if (problem) return null
    setUploading(true)
    try {
      return await api.addPhoto(new Uint8Array(await file.arrayBuffer()))
    } catch (err) {
      setPhotoError(errorText(err))
      return null
    } finally {
      setUploading(false)
    }
  }

  /** The paragraphs a voice note was written out into, wherever they are by now. */
  const wordsOf = (src: string): { text: string; end: number }[] => {
    const found: { text: string; end: number }[] = []
    editor?.state.doc.descendants((node, at) => {
      if (node.type.name === 'paragraph' && node.attrs.said === src && node.textContent.trim()) {
        found.push({ text: node.textContent, end: at + node.nodeSize })
      }
    })
    return found
  }

  /** Adds what was said under its voice note, and tells whether it did. The recording always stays. */
  const writeOut = async (src: string, asked?: SpeechLanguage): Promise<boolean> => {
    if (!editor || stopListening.current) return false
    // Read fresh: a recorder that is still running holds on to the choice from when it started.
    const spoken = asked ?? savedLanguage()
    const earlier = written?.src === src ? written : null
    const control = new AbortController()
    const stop = () => control.abort()
    stopListening.current = stop
    listeningTo.current = src
    setPhotoError(null)
    setWritten(null)
    setListening({ label: 'Getting ready to listen…', stop })
    const onProgress = (done: number) => setListening({ label: `Writing it out… ${Math.round(done * 100)}%`, stop })
    try {
      const { words, language: heardIn } = await transcribe(src, spoken, onProgress, control.signal)
      const paragraphs = wordsToParagraphs(words).map((paragraph) => ({ ...paragraph, attrs: { said: src } }))
      if (!paragraphs.length) {
        setPhotoError(
          spoken === 'auto'
            ? 'No words were heard in that voice note. Play it to check that the microphone picked you up.'
            : `No ${SPEECH_LANGUAGES[spoken].name} words were heard in that voice note. Try another language under “Spoken in”.`
        )
        setWritten(earlier)
        return false
      }
      // Found again now, because the writer may have typed or moved things meanwhile.
      let after = -1
      editor.state.doc.descendants((node, at) => {
        if (after < 0 && node.type.name === 'voice' && node.attrs.src === src) after = at + node.nodeSize
      })
      if (after < 0) return false
      // A second try, or the same words again, takes the place of the first, unless the writer has changed it since.
      let end = after
      for (const paragraph of earlier?.paragraphs ?? paragraphs) {
        const node = editor.state.doc.nodeAt(end)
        if (node?.type.name !== 'paragraph' || node.textContent !== paragraph.content?.[0]?.text) {
          end = after
          break
        }
        end += node.nodeSize
      }
      editor.chain().insertContentAt({ from: after, to: end }, paragraphs, { updateSelection: false }).run()
      setWritten({ src, language: heardIn, paragraphs })
      return true
    } catch (err) {
      if (!control.signal.aborted) setPhotoError(errorText(err))
      setWritten(earlier)
      return false
    } finally {
      stopListening.current = null
      if (!editor.isDestroyed) setListening(null)
    }
  }

  /** Puts the note's words in English, or English ones in the chosen language, under them, writing them out first if needed. */
  const translateVoice = async (src: string) => {
    if (!editor || stopListening.current) return
    if (!wordsOf(src).length && !(await writeOut(src))) return
    if (editor.isDestroyed) return
    const words = wordsOf(src).map(({ text }) => text)
    if (!words.length) return
    const from = languageOf(words.join(' '))
    const to = from === 'en' ? savedTarget() : 'en'
    const control = new AbortController()
    const stop = () => control.abort()
    stopListening.current = stop
    listeningTo.current = src
    setPhotoError(null)
    setListening({ label: 'Translating…', stop })
    const onFetching = (done: number) =>
      setListening({ label: done < 1 ? `Chrome is downloading the languages, just this once… ${Math.round(done * 100)}%` : 'Translating…', stop })
    try {
      const translated = await translate(words, from, to, onFetching, control.signal)
      // Found again now, as above. An earlier translation of this note is replaced.
      let place = wordsOf(src).at(-1)?.end
      let end = place
      editor.state.doc.descendants((node, at) => {
        if (node.type.name === 'translation' && node.attrs.of === src) {
          place = at
          end = at + node.nodeSize
        }
      })
      if (place === undefined || end === undefined) return
      const content = translated.map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }))
      editor
        .chain()
        .insertContentAt({ from: place, to: end }, { type: 'translation', attrs: { of: src, language: to }, content }, { updateSelection: false })
        .run()
      setWritten(null)
    } catch (err) {
      if (!control.signal.aborted) setPhotoError(errorText(err))
    } finally {
      stopListening.current = null
      if (!editor.isDestroyed) setListening(null)
    }
  }

  /** Takes a note or a translation off the page. The recording itself stays on disk, so undo and older versions still play it. */
  const deleteVoice = (note: HTMLElement) => {
    if (!editor) return
    let from = -1
    let to = -1
    editor.state.doc.descendants((node, at) => {
      if (editor.view.nodeDOM(at) !== note) return
      from = at
      to = at + node.nodeSize
    })
    if (from < 0) return
    const src = note.dataset.voice
    if (src && listeningTo.current === src) stopListening.current?.()
    if (written?.src === src) setWritten(null)
    editor.commands.deleteRange({ from, to })
  }

  const addVoice = (src: string, seconds: number, andWriteOut: boolean) => {
    insert({ type: 'voice', attrs: { src, seconds } })
    if (andWriteOut) void writeOut(src)
  }

  const saveDrawing = async (png: Blob) => {
    const src = await api.addPhoto(new Uint8Array(await png.arrayBuffer()))
    if (drawing?.from && editor?.isActive('image')) editor.commands.updateAttributes('image', { src })
    else insert({ type: 'image', attrs: { src, alt: DRAWING } })
  }

  const selection = editor?.state.selection
  const selected = selection && isNodeSelection(selection) ? selection.node : null
  const removable = selected && ['image', 'sticker'].includes(selected.type.name)
  const selectedDrawing = selected?.type.name === 'image' && selected.attrs.alt === DRAWING ? String(selected.attrs.src) : null


  insertPhotoFile.current = async (file: File) => {
    const src = await uploadPhoto(file)
    if (src) insert({ type: 'image', attrs: { src } })
  }

  const handlePickPhoto = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void insertPhotoFile.current(file)
  }

  return (
    <div className="editor-shell">
      {editable && editor && (
        <div className="editor-toolbar" role="toolbar" aria-label="Writing tools">
          <div className="format-tools" role="group" aria-label="Formatting">
          <button
            type="button"
            className={`tb-btn ${editor.isActive('bold') ? 'active' : ''}`}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold"
            aria-label="Bold"
            aria-pressed={editor.isActive('bold')}
          >
            <IconBold size={15} />
          </button>
          <button
            type="button"
            className={`tb-btn ${editor.isActive('italic') ? 'active' : ''}`}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic"
            aria-label="Italic"
            aria-pressed={editor.isActive('italic')}
          >
            <IconItalic size={15} />
          </button>
          <button
            type="button"
            className={`tb-btn ${editor.isActive('heading', { level: 2 }) ? 'active' : ''}`}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Heading"
            aria-label="Heading"
            aria-pressed={editor.isActive('heading', { level: 2 })}
          >
            <IconHeading size={15} />
          </button>
          <span className="tb-sep" aria-hidden="true" />
          <button
            type="button"
            className={`tb-btn ${editor.isActive('bulletList') ? 'active' : ''}`}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet list"
            aria-label="Bullet list"
            aria-pressed={editor.isActive('bulletList')}
          >
            <IconList size={15} />
          </button>
          <button
            type="button"
            className={`tb-btn ${editor.isActive('taskList') ? 'active' : ''}`}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            title="Checklist"
            aria-label="Checklist"
            aria-pressed={editor.isActive('taskList')}
          >
            <IconCheckList size={15} />
          </button>
          <button
            type="button"
            className={`tb-btn ${editor.isActive('blockquote') ? 'active' : ''}`}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            title="Quote"
            aria-label="Quote"
            aria-pressed={editor.isActive('blockquote')}
          >
            <IconQuote size={15} />
          </button>
          </div>
          <div className="insert-tools" role="group" aria-label="Add to this page">
          <button type="button" className="insert-btn" onClick={handlePickPhoto} disabled={uploading} title="Add photo" aria-label="Add photo">
            <IconPhoto size={17} />
            <span aria-hidden="true">Photo</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            className={`insert-btn ${adding === 'stickers' ? 'active' : ''}`}
            onClick={() => setAdding(adding === 'stickers' ? null : 'stickers')}
            aria-expanded={adding === 'stickers'}
          >
            <IconSticker size={17} />
            Stickers
          </button>
          <button
            type="button"
            className={`insert-btn ${adding === 'emojis' ? 'active' : ''}`}
            onClick={() => setAdding(adding === 'emojis' ? null : 'emojis')}
            aria-expanded={adding === 'emojis'}
          >
            <IconSmile size={17} />
            Emojis
          </button>
          <button
            type="button"
            className="insert-btn"
            onClick={() => setDrawing({ from: selectedDrawing })}
            title={selectedDrawing ? 'Carry on with this drawing' : 'Draw'}
            aria-label={selectedDrawing ? 'Carry on with this drawing' : 'Draw'}
          >
            <IconBrush size={17} />
            <span aria-hidden="true">Draw</span>
          </button>
          <button
            type="button"
            className={`insert-btn ${adding === 'sections' ? 'active' : ''}`}
            onClick={() => setAdding(adding === 'sections' ? null : 'sections')}
            aria-expanded={adding === 'sections'}
          >
            <IconTemplate size={17} />
            Sections
          </button>
          {onBusy && <VoiceRecorder onRecorded={addVoice} onBusy={setRecording} />}
          {removable && (
            <button type="button" className="tb-btn tb-remove" onClick={() => editor.chain().focus().deleteSelection().run()}>
              <IconTrash size={14} />
              Remove
            </button>
          )}
          </div>
          {uploading && <span className="tb-note">Adding picture…</span>}
          {listening ? (
            <div className="recorder-bar" role="status">
              <span>{listening.label}</span>
              <button type="button" className="btn-soft" onClick={listening.stop}>
                Stop
              </button>
            </div>
          ) : (
            onBusy &&
            (recording || selected?.type.name === 'voice') && (
              <div className="recorder-bar">
                <label>
                  Spoken in{' '}
                  <select
                    className="speech-language"
                    value={language}
                    onChange={(event) => {
                      const chosen = event.target.value as SpokenChoice
                      setLanguage(chosen)
                      saveLanguage(chosen)
                    }}
                  >
                    <option value="auto">Work it out for me</option>
                    {Object.entries(SPEECH_LANGUAGES).map(([code, { name }]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Translate English to{' '}
                  <select
                    className="speech-language"
                    value={target}
                    onChange={(event) => {
                      const chosen = event.target.value as IndianLanguage
                      setTarget(chosen)
                      saveTarget(chosen)
                    }}
                  >
                    {INDIAN_LANGUAGES.map((code) => (
                      <option key={code} value={code}>
                        {SPEECH_LANGUAGES[code].name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )
          )}
          {written && !listening && (
            <div className="recorder-bar" role="status">
              <label>
                Written out in{' '}
                <select
                  className="speech-language"
                  value={written.language}
                  onChange={(event) => void writeOut(written.src, event.target.value as SpeechLanguage)}
                >
                  {Object.entries(SPEECH_LANGUAGES).map(([code, { name }]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn-soft" onClick={() => void translateVoice(written.src)}>
                Translate to {SPEECH_LANGUAGES[written.language === 'en' ? target : 'en'].name}
              </button>
              <button type="button" className="btn-soft" onClick={() => setWritten(null)}>
                Looks right
              </button>
            </div>
          )}
          {adding === 'emojis' && (
            <EmojiPicker
              onPick={(emoji) => {
                editor.chain().focus().insertContentAt(editor.state.selection.to, emoji).run()
              }}
            />
          )}
          {adding === 'stickers' && (
            <StickerPicker
              onUpload={uploadPhoto}
              onPick={(sticker) => {
                insert({ type: 'sticker', attrs: { ...sticker, tilt: Math.round(Math.random() * 20 - 10) } })
                setAdding(null)
              }}
            />
          )}
          {adding === 'sections' && (
            <div className="section-picker" role="group" aria-label="Sections">
              {SECTIONS.map((section) => (
                <button key={section.name} type="button" className="section-choice" onClick={() => addSection(section)}>
                  <span aria-hidden="true">{section.icon}</span>
                  {section.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {drawing && <DrawingCanvas from={drawing.from} onSave={saveDrawing} onClose={() => setDrawing(null)} />}

      {photoError && (
        <div className="inline-error" role="alert">
          <span>{photoError}</span>
          <button type="button" className="text-btn" onClick={() => setPhotoError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div
        className={`editor-ruled-area ${editable ? '' : 'readonly'}`}
        onMouseDownCapture={(event) => {
          // Selecting the note here would open the language choice above, and move the button before the click lands.
          if (!(event.target as HTMLElement).closest('[data-voice] button, [data-translation] button')) return
          event.preventDefault()
          event.stopPropagation()
        }}
        onClick={(event) => {
          const target = event.target as HTMLElement
          const note = target.closest<HTMLElement>('[data-voice], [data-translation]')
          if (!note || !editable) return
          if (target.closest('.voice-delete')) deleteVoice(note)
          else if (target.closest('.voice-write') && note.dataset.voice) void writeOut(note.dataset.voice)
          else if (target.closest('.voice-translate') && note.dataset.voice) void translateVoice(note.dataset.voice)
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}
