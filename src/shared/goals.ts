import { addDays } from './dates'
import type { Goal, GoalFields, JournalKind } from './types'

const goal = (emoji: string, name: string, target: number, unit: string, per: 'day' | 'week' = 'day'): GoalFields => ({
  emoji, name, target, unit, per
})

interface Kind {
  name: string
  emblem: string
  about: string
  /** What a new page starts from. */
  template?: string
  starters: GoalFields[]
  /** Offered when adding a goal. */
  ideas: GoalFields[]
}

/** The kinds of journal. All but a plain diary have goals. */
export const KINDS: Record<JournalKind, Kind> = {
  diary: { name: 'Diary', emblem: '📔', about: 'Just pages to write on', starters: [], ideas: [] },
  fitness: {
    name: 'Fitness',
    emblem: '💪',
    about: 'Moving, training and rest',
    template: 'builtin:workout',
    starters: [goal('🏃', 'Move', 30, 'minutes'), goal('👟', 'Walk', 7000, 'steps'), goal('🏋️', 'Work out', 3, '', 'week')],
    ideas: [goal('🧘', 'Stretch', 1, ''), goal('😴', 'Sleep', 8, 'hours'), goal('🚴', 'Cycle', 20, 'km', 'week'), goal('🌿', 'Rest day', 1, '', 'week')]
  },
  diet: {
    name: 'Diet',
    emblem: '🥗',
    about: 'Meals, water and how food feels',
    template: 'builtin:food',
    starters: [goal('💧', 'Drink water', 8, 'glasses'), goal('🥕', 'Fruit and vegetables', 5, 'portions'), goal('🍳', 'Cook at home', 4, '', 'week')],
    ideas: [goal('🥣', 'Eat breakfast', 1, ''), goal('🍽️', 'Eat without a screen', 1, ''), goal('🍲', 'Try a new recipe', 1, '', 'week'), goal('🛒', 'Plan the week’s meals', 1, '', 'week')]
  },
  study: {
    name: 'Study',
    emblem: '📚',
    about: 'Hours, pages and revision',
    template: 'builtin:study',
    starters: [goal('⏱️', 'Study', 60, 'minutes'), goal('📖', 'Read', 20, 'pages'), goal('📝', 'Go over my notes', 1, '')],
    ideas: [goal('🧮', 'Practice questions', 10, 'questions'), goal('🃏', 'Flash cards', 20, 'cards'), goal('🧪', 'Practice test', 1, '', 'week'), goal('📵', 'Phone away while studying', 1, '')]
  },
  goals: {
    name: 'My goals',
    emblem: '🎯',
    about: 'Anything you want to keep up',
    starters: [],
    ideas: [goal('📖', 'Read', 10, 'pages'), goal('🧘', 'Meditate', 10, 'minutes'), goal('🌅', 'Get up on time', 1, ''), goal('🎸', 'Practise', 3, '', 'week'), goal('📞', 'Call someone I love', 1, '', 'week')]
  }
}

/** The first day of the day or week (from Monday) that a date belongs to. */
export function periodStart(per: 'day' | 'week', date: string): string {
  return per === 'day' ? date : addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))
}

/** Whether one tap says it all, rather than an amount. */
export const isTick = ({ unit, per, target }: GoalFields): boolean => !unit && (per === 'day' ? target === 1 : target <= 7)

/** How much one tap of plus adds. */
export const stepOf = (target: number): number =>
  target <= 20 ? 1 : target <= 120 ? 5 : target <= 1000 ? 50 : target <= 20_000 ? 500 : 1000

/** How far a goal got in the day or week around a date. Past periods are held to the target they had. */
export function progressOf(goal: Goal, date: string, today: string): { total: number; target: number; done: boolean } {
  const start = periodStart(goal.per, date)
  const end = goal.per === 'day' ? start : addDays(start, 6)
  const marks = goal.marks.filter((mark) => mark.date >= start && mark.date <= end)
  const total = Number(marks.reduce((sum, mark) => sum + mark.amount, 0).toFixed(2))
  const target = today <= end ? goal.target : (marks.at(-1)?.target ?? goal.target)
  return { total, target, done: total >= target }
}

/** Days or weeks reached in a row. The current one still has time, so it only ever adds. */
export function goalStreak(goal: Goal, today: string): number {
  const back = goal.per === 'day' ? -1 : -7
  let date = periodStart(goal.per, today)
  let count = progressOf(goal, date, today).done ? 1 : 0
  for (date = addDays(date, back); progressOf(goal, date, today).done; date = addDays(date, back)) count++
  return count
}
