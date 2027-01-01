import type { DocNode, Template } from '../shared/types'
import { EMPTY_DOC } from '../shared/doc'

const text = (value: string): DocNode[] => (value ? [{ type: 'text', text: value }] : [])
const p = (value = ''): DocNode => ({ type: 'paragraph', content: text(value) })
const h = (value: string): DocNode => ({ type: 'heading', attrs: { level: 2 }, content: text(value) })
const quote = (value: string): DocNode => ({ type: 'blockquote', content: [p(value)] })
const numbered = (count: number): DocNode => ({
  type: 'orderedList',
  content: Array.from({ length: count }, () => ({ type: 'listItem', content: [p()] }))
})
const tasks = (count: number): DocNode => ({
  type: 'taskList',
  content: Array.from({ length: count }, () => ({ type: 'taskItem', attrs: { checked: false }, content: [p()] }))
})
const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content })

const make = (id: string, name: string, description: string, content: DocNode): Template => ({
  id: `builtin:${id}`,
  name,
  description,
  content,
  builtIn: true
})

export const BUILT_IN_TEMPLATES: Template[] = [
  make('blank', 'Blank page', 'Nothing but paper.', EMPTY_DOC),
  make(
    'daily',
    'Daily reflection',
    'Look back on the day in three short parts.',
    doc(h('What happened today'), p(), h('How it felt'), p(), h('What I want to carry into tomorrow'), p())
  ),
  make(
    'gratitude',
    'Gratitude',
    'Three good things, and why they mattered.',
    doc(h('Three things I am grateful for'), numbered(3), h('Someone who made a difference'), p(), h('A small moment worth keeping'), p())
  ),
  make(
    'morning',
    'Morning pages',
    'Empty your head before the day starts.',
    doc(quote('Keep writing. It does not have to be good, or make sense.'), p())
  ),
  make(
    'weekly',
    'Weekly review',
    'Close one week and set up the next.',
    doc(h('Highlights'), p(), h('What was hard'), p(), h('What I learned'), p(), h('Next week'), tasks(3))
  ),
  make(
    'travel',
    'Travel log',
    'Places, people and food from the road.',
    doc(h('Where I am'), p(), h('What I saw'), p(), h('Best thing I ate'), p(), h('Something I do not want to forget'), p())
  ),
  make(
    'question',
    'Question map',
    'One big question, answered from several sides.',
    doc(h('What makes me happy?'), quote('People: '), quote('Places: '), quote('Small things: '), quote('Things I make or do: '), h('What the notes have in common'), p())
  ),
  make(
    'workout',
    'Workout log',
    'What you did and how your body felt.',
    doc(h('What I did today'), p(), h('How my body felt'), p(), h('Something I am proud of'), p(), h('Next time'), tasks(2))
  ),
  make(
    'food',
    'Food diary',
    'Meals, and how they made you feel.',
    doc(h('Breakfast'), p(), h('Lunch'), p(), h('Dinner'), p(), h('In between'), p(), h('How food felt today'), p())
  ),
  make(
    'study',
    'Study session',
    'What you covered, and what is still unclear.',
    doc(h('What I am working on'), p(), h('In my own words'), p(), h('Still unclear'), p(), h('Next session'), tasks(3))
  )
]
