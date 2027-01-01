import { SPEECH_LANGUAGES, type SpeechLanguage } from './speech'
import type { DocNode } from './types'

export const EMPTY_DOC: DocNode = { type: 'doc', content: [{ type: 'paragraph' }] }

const INLINE = new Set(['text', 'hardBreak', 'sticker'])

/** The `alt` text that tells a drawing from a photo. */
export const DRAWING = 'Drawing'

export const formatDuration = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** Animated stickers come with the app, unlike the writer's own pictures. */
export const isAnimated = (src: unknown): boolean => typeof src === 'string' && src.startsWith('/stickers/')

const voiceLabel = (node: DocNode): string => `voice note ${formatDuration(Number(node.attrs?.seconds ?? 0))}`
export const translationLabel = (language: unknown): string =>
  `Translation · ${SPEECH_LANGUAGES[language as SpeechLanguage]?.name ?? 'Voice note'}`
/** Words are set apart, or they would run into the writing on either side. */
const stickerText = (node: DocNode): string =>
  node.attrs?.art ? `[${String(node.attrs.emoji)}]` : String(node.attrs?.emoji ?? '[sticker]')

/** Plain text with one line per block, used for search, excerpts and comparing versions. */
export function docToText(node: DocNode): string {
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'hardBreak') return '\n'
  if (node.type === 'image') return node.attrs?.alt === DRAWING ? '[drawing]' : '[photo]'
  if (node.type === 'sticker') return stickerText(node)
  if (node.type === 'voice') return `[${voiceLabel(node)}]`
  const children = node.content ?? []
  const separator = children.every((child) => INLINE.has(child.type)) ? '' : '\n'
  return children.map(docToText).join(separator)
}

/** Words a person wrote, leaving out translations, stickers and the labels that stand in for photos and recordings. */
export function countWords(node: DocNode): number {
  if (['voice', 'translation', 'image', 'sticker'].includes(node.type)) return 0
  const children = node.content ?? []
  if (children.some((child) => child.type === 'text')) {
    const text = children.map((child) => (child.type === 'text' ? child.text : ' ')).join('')
    return text.split(/\s+/).filter(Boolean).length
  }
  return children.reduce((sum, child) => sum + countWords(child), 0)
}

function inline(nodes: DocNode[] = [], filePath: (src: string) => string): string {
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '  \n'
      if (node.type === 'sticker') return node.attrs?.src && !isAnimated(node.attrs.src) ? `![sticker](${filePath(String(node.attrs.src))})` : stickerText(node)
      let text = (node.text ?? '').replace(/([\\`*_[\]])/g, '\\$1')
      for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') text = `**${text}**`
        else if (mark.type === 'italic') text = `*${text}*`
        else if (mark.type === 'strike') text = `~~${text}~~`
        else if (mark.type === 'link') text = `[${text}](${String(mark.attrs?.href ?? '')})`
      }
      return text
    })
    .join('')
}

const indent = (text: string, by: string): string => text.split('\n').join(`\n${by}`)

export function docToMarkdown(node: DocNode, filePath: (src: string) => string): string {
  const children = node.content ?? []
  const blocks = (): string => children.map((c) => docToMarkdown(c, filePath)).join('\n\n')
  switch (node.type) {
    case 'paragraph':
      return inline(children, filePath)
    case 'heading':
      return `${'#'.repeat(Number(node.attrs?.level ?? 2))} ${inline(children, filePath)}`
    case 'bulletList':
      return children.map((c) => `- ${indent(docToMarkdown(c, filePath), '  ')}`).join('\n')
    case 'orderedList':
      return children.map((c, i) => `${i + 1}. ${indent(docToMarkdown(c, filePath), '   ')}`).join('\n')
    case 'taskList':
      return children
        .map((c) => `- [${c.attrs?.checked ? 'x' : ' '}] ${indent(docToMarkdown(c, filePath), '  ')}`)
        .join('\n')
    case 'blockquote':
      return `> ${indent(blocks(), '> ')}`
    case 'translation':
      return `> *${translationLabel(node.attrs?.language)}*\n>\n> ${indent(blocks(), '> ')}`
    case 'codeBlock':
      return `\`\`\`\n${docToText(node)}\n\`\`\``
    case 'horizontalRule':
      return '---'
    case 'image':
      return `![${node.attrs?.alt === DRAWING ? 'drawing' : 'photo'}](${filePath(String(node.attrs?.src ?? ''))})`
    case 'voice':
      return `[${voiceLabel(node)}](${filePath(String(node.attrs?.src ?? ''))})`
    default:
      return blocks()
  }
}
