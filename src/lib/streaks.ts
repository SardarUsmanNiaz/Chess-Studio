export type DailyActivity = {
  date: string
  puzzles: number
  games: number
  reviews: number
  drills: number
}

export type ActivityKind = 'puzzles' | 'games' | 'reviews' | 'drills'

export function todayDateKey(now = Date.now()): string {
  const d = new Date(now)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function previousDayKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() - 1)
  return todayDateKey(dt.getTime())
}

export function isActiveDay(day: DailyActivity | undefined): boolean {
  if (!day) return false
  return day.puzzles + day.games + day.reviews + day.drills > 0
}

export function computeStreakSummary(activities: readonly DailyActivity[], today = todayDateKey()) {
  const map = new Map<string, DailyActivity>()
  for (const item of activities) {
    if (isActiveDay(item)) map.set(item.date, item)
  }

  let current = 0
  let cursor = map.has(today) ? today : previousDayKey(today)
  while (map.has(cursor)) {
    current++
    cursor = previousDayKey(cursor)
  }

  const sortedDates = [...map.keys()].sort()
  let longest = 0
  let run = 0
  let prev = ''
  for (const date of sortedDates) {
    if (prev && previousDayKey(date) === prev) run++
    else run = 1
    if (run > longest) longest = run
    prev = date
  }

  const todayEntry = map.get(today) ?? { date: today, puzzles: 0, games: 0, reviews: 0, drills: 0 }
  return {
    current,
    longest,
    today: todayEntry,
    goals: {
      puzzle: todayEntry.puzzles > 0,
      game: todayEntry.games > 0,
      review: todayEntry.reviews > 0 || todayEntry.drills > 0,
    },
  }
}
