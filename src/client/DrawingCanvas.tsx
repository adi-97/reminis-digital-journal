import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { errorText } from './api'

const WIDTH = 1200
const HEIGHT = 800
const PAPER = '#fffdf8'
const COLORS = ['#2f2622', '#d6404f', '#ee8a3a', '#f0c02f', '#3f9b62', '#2f7fc4', '#7b55b8', '#e77fb0']
const TOOLS = { pen: 'Pen', highlighter: 'Highlighter', rainbow: 'Rainbow', eraser: 'Eraser' } as const

type Tool = keyof typeof TOOLS
interface Stroke { tool: Tool; color: string; size: number; points: [x: number, y: number][] }

function draw(ctx: CanvasRenderingContext2D, { tool, color, size, points }: Stroke): void {
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = tool === 'highlighter' ? size * 3 : tool === 'eraser' ? size * 4 : size
  ctx.strokeStyle = tool === 'eraser' ? PAPER : color
  if (tool === 'highlighter') {
    ctx.globalAlpha = 0.35
    ctx.globalCompositeOperation = 'multiply'
  }
  const at = (i: number) => points[Math.min(i, points.length - 1)]
  if (tool === 'rainbow') {
    for (let i = 0; i < points.length; i++) {
      ctx.strokeStyle = `hsl(${(i * 7) % 360} 85% 58%)`
      ctx.beginPath()
      ctx.moveTo(...at(i))
      ctx.lineTo(...at(i + 1))
      ctx.stroke()
    }
  } else {
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i]
      const [nx, ny] = at(i + 1)
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
    }
    if (points.length === 1) ctx.lineTo(...points[0])
    ctx.stroke()
  }
  ctx.restore()
}

interface Props {
  /** An earlier drawing to carry on with. */
  from: string | null
  onSave: (png: Blob) => Promise<void>
  onClose: () => void
}

export function DrawingCanvas({ from, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Everything except the stroke being drawn, so long drawings stay quick.
  const settled = useRef<HTMLCanvasElement | null>(null)
  const base = useRef<HTMLImageElement | null>(null)
  const current = useRef<Stroke | null>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [undone, setUndone] = useState<Stroke[]>([])
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(6)
  const [ready, setReady] = useState(!from)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    dialog.current?.showModal()
    if (!from) return
    const image = new Image()
    image.onload = () => {
      base.current = image
      setReady(true)
    }
    image.onerror = () => setError('The earlier drawing could not be opened.')
    image.src = from
  }, [from])

  const show = () => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !settled.current) return
    ctx.drawImage(settled.current, 0, 0)
    if (current.current) draw(ctx, current.current)
  }

  useEffect(() => {
    settled.current ??= Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
    const ctx = settled.current.getContext('2d')!
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    if (base.current) ctx.drawImage(base.current, 0, 0, WIDTH, HEIGHT)
    strokes.forEach((s) => draw(ctx, s))
    show()
  }, [strokes, ready])

  const point = (event: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.current!.getBoundingClientRect()
    return [((event.clientX - box.left) / box.width) * WIDTH, ((event.clientY - box.top) / box.height) * HEIGHT]
  }

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || !event.isPrimary || !ready || saving) return
    event.currentTarget.setPointerCapture(event.pointerId)
    current.current = { tool, color, size, points: [point(event)] }
    show()
  }
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!current.current || !event.isPrimary) return
    const steps = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const step of steps.length ? steps : [event]) current.current.points.push(point(step))
    show()
  }
  const up = () => {
    const stroke = current.current
    if (!stroke) return
    current.current = null
    setStrokes((all) => [...all, stroke])
    setUndone([])
  }

  const undo = () => {
    if (!strokes.length) return
    setUndone([...undone, strokes.at(-1)!])
    setStrokes(strokes.slice(0, -1))
  }
  const redo = () => {
    if (!undone.length) return
    setStrokes([...strokes, undone.at(-1)!])
    setUndone(undone.slice(0, -1))
  }

  const close = () => {
    if (saving || (strokes.length > 0 && !window.confirm('Close without adding this drawing?'))) return
    onClose()
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const png = await new Promise<Blob | null>((done) => canvas.current!.toBlob(done, 'image/png'))
      if (!png) throw new Error('The drawing could not be turned into a picture.')
      await onSave(png)
      onClose()
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="drawing"
      aria-label="Drawing canvas"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (!(e.ctrlKey || e.metaKey)) return
        const key = e.key.toLowerCase()
        if (key !== 'z' && key !== 'y') return
        e.preventDefault()
        if (key === 'y' || e.shiftKey) redo()
        else undo()
      }}
    >
      <div className="drawing-tools">
        <div className="segmented" role="group" aria-label="Tool">
          {(Object.keys(TOOLS) as Tool[]).map((t) => (
            <button key={t} type="button" className={tool === t ? 'active' : ''} aria-pressed={tool === t} onClick={() => setTool(t)}>
              {TOOLS[t]}
            </button>
          ))}
        </div>
        <div className="drawing-colors" role="group" aria-label="Colour">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={color === c ? 'active' : ''}
              style={{ background: c }}
              aria-label={`Colour ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
            />
          ))}
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Any colour" title="Any colour" />
        </div>
        <label className="drawing-size">
          Size
          <input type="range" min="2" max="40" value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
        <button type="button" className="btn-soft" onClick={undo} disabled={!strokes.length}>
          Undo
        </button>
        <button type="button" className="btn-soft" onClick={redo} disabled={!undone.length}>
          Redo
        </button>
      </div>
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="drawing-actions">
        {error && <span role="alert">{error}</span>}
        <button type="button" className="btn-soft" onClick={close} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving || !ready || !strokes.length}>
          {saving ? 'Adding…' : 'Add to page'}
        </button>
      </div>
    </dialog>
  )
}
