import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays, formatDate } from '../shared/dates'
import { goalStreak, isTick, KINDS, periodStart, progressOf, stepOf } from '../shared/goals'
import type { Goal, GoalFields, Journal } from '../shared/types'
import { api, errorText } from './api'
import { IconCheck, IconChevronLeft, IconChevronRight, IconPen, IconPlus, IconTrash } from './icons'

const EMOJIS = ['🎯', '🏃', '🏋️', '🧘', '👟', '😴', '💧', '🥕', '🍳', '🥣', '📖', '📝', '⏱️', '🎸', '🎨', '🧹', '💰', '📵', '🌅', '💛']
const BLANK: GoalFields = { name: '', emoji: '🎯', target: 1, unit: '', per: 'day' }

const count = (n: number): string => n.toLocaleString(undefined, { maximumFractionDigits: 2 })

/** Typing is kept apart until it is finished, so "2." on the way to "2.5" saves nothing. */
function Amount({ label, value, onSet }: { label: string; value: number; onSet: (amount: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const finish = () => {
    const amount = Number(draft)
    if (draft !== null && amount >= 0 && amount !== value) onSet(amount)
    setDraft(null)
  }
  return (
    <input
      className="goal-amount"
      type="number"
      min={0}
      step="any"
      inputMode="decimal"
      aria-label={label}
      value={draft ?? String(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => event.key === 'Enter' && finish()}
    />
  )
}

function GoalForm({ goal, onSave, onCancel, onRemove }: {
  goal?: Goal
  onSave: (fields: GoalFields) => Promise<void>
  onCancel: () => void
  onRemove?: () => void
}) {
  const [fields, setFields] = useState<GoalFields>(goal ?? BLANK)
  const [target, setTarget] = useState(String(fields.target))
  const [error, setError] = useState('')
  const put = (part: Partial<GoalFields>) => setFields({ ...fields, ...part })
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const { name, emoji, unit, per } = fields
      await onSave({ name, emoji, unit, per, target: Number(target) })
    } catch (err) {
      setError(errorText(err))
    }
  }
  return (
    <form className="goal-form" aria-label={goal ? `Change ${goal.name}` : 'New goal'} onSubmit={(event) => void save(event)}>
      <input
        className="field-input"
        aria-label="Goal"
        placeholder="What do you want to do?"
        maxLength={60}
        autoFocus
        value={fields.name}
        onChange={(event) => put({ name: event.target.value })}
      />
      <div className="goal-emojis" role="group" aria-label="Picture">
        {EMOJIS.map((emoji) => (
          <button key={emoji} type="button" aria-pressed={fields.emoji === emoji} onClick={() => put({ emoji })}>{emoji}</button>
        ))}
      </div>
      <div className="goal-measure">
        <input className="field-input" type="number" min={0} step="any" required aria-label="How much" value={target} onChange={(event) => setTarget(event.target.value)} />
        <input
          className="field-input"
          aria-label="Counted in"
          placeholder="times, or minutes, pages…"
          maxLength={20}
          value={fields.unit}
          onChange={(event) => put({ unit: event.target.value })}
        />
        <select
          className="field-select"
          aria-label="How often"
          value={fields.per}
          disabled={Boolean(goal)}
          onChange={(event) => put({ per: event.target.value as GoalFields['per'] })}
        >
          <option value="day">every day</option>
          <option value="week">every week</option>
        </select>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="goal-form-actions">
        {onRemove && (
          <button type="button" className="btn-danger" onClick={onRemove}>
            <IconTrash size={14} />
            Remove
          </button>
        )}
        <button type="button" className="btn-soft" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save goal</button>
      </div>
    </form>
  )
}

/** The goals of one journal, for one day at a time. */
export function GoalsPanel({ journal, today }: { journal: Journal; today: string }) {
  const [goals, setGoals] = useState<Goal[] | null>(null)
  /** Null follows today, also past midnight. */
  const [date, setDate] = useState<string | null>(null)
  /** The goal being changed, or 'new'. */
  const [form, setForm] = useState<string | null>(null)
  const [removed, setRemoved] = useState<Goal | null>(null)
  const [error, setError] = useState('')
  /** Amounts are sent one after another, so quick taps cannot arrive out of order. */
  const sending = useRef<Promise<unknown>>(Promise.resolve())
  const day = date ?? today

  const load = useCallback(async () => {
    try {
      setGoals(await api.listGoals(journal.id))
    } catch (err) {
      setError(errorText(err))
    }
  }, [journal.id])
  useEffect(() => void load(), [load])

  const mark = (goal: Goal, amount: number) => {
    const clean = Math.max(0, Number(amount.toFixed(2)))
    setError('')
    const marks = goal.marks.filter((m) => m.date !== day)
    if (clean) marks.push({ date: day, amount: clean, target: goal.target })
    marks.sort((a, b) => (a.date < b.date ? -1 : 1))
    setGoals((all) => all?.map((g) => (g.id === goal.id ? { ...g, marks } : g)) ?? null)
    sending.current = sending.current
      .then(() => api.markGoal(goal.id, day, clean))
      .catch((err) => {
        setError(errorText(err))
        return load()
      })
  }

  const act = async (work: Promise<unknown>) => {
    await work
    setForm(null)
    setError('')
    await load()
  }
  const remove = (goal: Goal) => {
    setRemoved(goal)
    act(api.deleteGoal(goal.id)).catch((err) => setError(errorText(err)))
  }

  const reached = goals?.filter((goal) => progressOf(goal, day, today).done).length ?? 0
  const ideas = KINDS[journal.kind].ideas.filter((idea) => !goals?.some((goal) => goal.name === idea.name))
  const week = Array.from({ length: 7 }, (_, i) => addDays(periodStart('week', day), i))
  const dayName = day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : formatDate(day, { weekday: 'short', month: 'short', day: 'numeric' })

  return (
    <>
      <div className="panel-header">
        <h2 className="panel-title">Goals</h2>
        <div className="goal-day">
          <button type="button" className="icon-btn" aria-label="Day before" onClick={() => setDate(addDays(day, -1))}>
            <IconChevronLeft size={16} />
          </button>
          <span aria-live="polite">{dayName}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Day after"
            disabled={day >= today}
            onClick={() => setDate(addDays(day, 1) === today ? null : addDays(day, 1))}
          >
            <IconChevronRight size={16} />
          </button>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {removed && (
        <p className="backup-status goal-removed" role="status">
          Removed “{removed.name}”.
          <button
            type="button"
            className="text-btn"
            onClick={() => void act(api.undeleteGoal(removed.id)).then(() => setRemoved(null), (err) => setError(errorText(err)))}
          >
            Undo
          </button>
        </p>
      )}

      {goals && goals.length > 0 && (
        <div className="goal-summary">
          <span>{reached === goals.length ? 'All of them reached 🎉' : `${reached} of ${goals.length} reached`}</span>
          <span className="goal-bar" aria-hidden="true"><i style={{ width: `${(reached / goals.length) * 100}%` }} /></span>
        </div>
      )}

      <ul className="goal-list">
        {goals?.map((goal) => {
          if (form === goal.id) {
            return (
              <li key={goal.id}>
                <GoalForm
                  goal={goal}
                  onCancel={() => setForm(null)}
                  onRemove={() => remove(goal)}
                  onSave={(fields) => act(sending.current.then(() => api.updateGoal(goal.id, fields)))}
                />
              </li>
            )
          }
          const { total, target, done } = progressOf(goal, day, today)
          const amount = goal.marks.find((m) => m.date === day)?.amount ?? 0
          const streak = goalStreak(goal, today)
          const when = goal.per === 'day' ? '' : day >= periodStart('week', today) ? ' this week' : ' that week'
          const onDay = (at: string) => goal.marks.find((m) => m.date === at)
          const met = week.filter((at) => (goal.per === 'day' ? progressOf(goal, at, today).done : onDay(at)))
          return (
            <li key={goal.id} className={`goal-card ${done ? 'done' : ''}`}>
              <span className="goal-emoji" aria-hidden="true">{goal.emoji}</span>
              <div className="goal-words">
                <strong>{goal.name}</strong>
                <span>
                  {isTick(goal) && goal.per === 'day' ? (done ? 'Done' : 'Not yet') : `${count(total)} of ${count(target)} ${goal.unit}`.trim() + when}
                </span>
              </div>
              {isTick(goal) ? (
                <button type="button" className="goal-tick" aria-label={`${goal.name} done`} aria-pressed={amount > 0} onClick={() => mark(goal, amount ? 0 : 1)}>
                  <IconCheck size={20} />
                </button>
              ) : (
                <div className="goal-steps">
                  <button type="button" aria-label={`Less: ${goal.name}`} disabled={!amount} onClick={() => mark(goal, amount - stepOf(goal.target))}>−</button>
                  <Amount label={`${goal.name}: amount`} value={amount} onSet={(next) => mark(goal, next)} />
                  <button type="button" aria-label={`More: ${goal.name}`} onClick={() => mark(goal, amount + stepOf(goal.target))}>+</button>
                </div>
              )}
              <div className="goal-foot">
                {(goal.per === 'week' || !isTick(goal)) && (
                  <span className="goal-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (total / target) * 100)}%` }} /></span>
                )}
                <span className="goal-week" role="img" aria-label={`${met.length} of 7 days this week`}>
                  {week.map((at) => (
                    <i
                      key={at}
                      className={`${met.includes(at) ? 'met' : onDay(at) ? 'some' : ''} ${at === day ? 'now' : ''}`}
                      title={formatDate(at, { weekday: 'long' })}
                    />
                  ))}
                </span>
                {streak > 1 && <span className="goal-streak">🔥 {streak} {goal.per === 'day' ? 'days' : 'weeks'}</span>}
                <button type="button" className="icon-btn" aria-label={`Change ${goal.name}`} onClick={() => setForm(goal.id)}>
                  <IconPen size={14} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {form === 'new' ? (
        <GoalForm onCancel={() => setForm(null)} onSave={(fields) => act(api.createGoal(journal.id, fields))} />
      ) : (
        goals && (
          <div className="goal-adding">
            {!goals.length && <p className="muted">No goals yet. Add one of your own, or start from an idea.</p>}
            <button type="button" className="btn-primary" onClick={() => setForm('new')}>
              <IconPlus size={14} />
              Add a goal
            </button>
            {ideas.length > 0 && (
              <div className="tag-suggestions" role="group" aria-label="Ideas">
                {ideas.map((idea) => (
                  <button
                    key={idea.name}
                    type="button"
                    className="tag-suggestion"
                    onClick={() => act(api.createGoal(journal.id, idea)).catch((err) => setError(errorText(err)))}
                  >
                    {idea.emoji} {idea.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      )}
    </>
  )
}
