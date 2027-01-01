import type { DocNode } from '../shared/types'

const text = (value: string): DocNode => ({ type: 'paragraph', content: [{ type: 'text', text: value }] })
const empty: DocNode = { type: 'paragraph' }
const list = (rows: number): DocNode => ({
  type: 'bulletList',
  content: Array.from({ length: rows }, () => ({ type: 'listItem', content: [empty] }))
})
const tasks = (rows: number): DocNode => ({
  type: 'taskList',
  content: Array.from({ length: rows }, () => ({ type: 'taskItem', attrs: { checked: false }, content: [empty] }))
})

/** Ready-made parts of a page: a heading, and somewhere to write under it. */
export const SECTIONS: { name: string; icon: string; body: DocNode[] }[] = [
  { name: 'To do', icon: '✅', body: [tasks(3)] },
  { name: 'Highlights', icon: '🌟', body: [list(3)] },
  { name: 'Grateful for', icon: '💛', body: [list(3)] },
  { name: 'How I feel', icon: '💭', body: [empty, empty] },
  { name: 'Goals', icon: '🎯', body: [tasks(3)] },
  { name: 'Meals', icon: '🍽️', body: [text('Breakfast: '), text('Lunch: '), text('Dinner: ')] },
  { name: 'Habits', icon: '🌱', body: [tasks(4)] },
  { name: 'Words to keep', icon: '💬', body: [{ type: 'blockquote', content: [empty] }] }
]
