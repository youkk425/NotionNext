/**
 * 文章活动热力图数据聚合工具
 *
 * 统计本站文章在最近 N 周内每天的「发布 / 更新」活动强度，
 * 供 endspace 首页热力图组件使用。纯函数、无副作用、无外部依赖。
 *
 * 设计约束：
 * - 时间窗口为滚动的 `weeks` 周（默认 53 ≈ 12 个月），以周日为每周起点。
 * - 日期按「本地日历日」归一化（YYYY-MM-DD），避免 UTC 换算造成的错日。
 * - 同一篇文章在同一天既发布又更新时，只计一次（并集去重）。
 * - 日期字段兼容 Date / ISO 字符串 / 毫秒时间戳三种形态。
 */

/** @typedef {Date|string|number} DateLike */
/** @typedef {{ date: string, count: number, level: number }} ActivityDay */
/** @typedef {{ days: ActivityDay[], total: number, range: { start: string, end: string }, maxCount: number }} ActivityCalendar */

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DEFAULT_WEEKS = 53
const DAYS_PER_WEEK = 7

/**
 * 将 Date 对象格式化为本地日历日的 YYYY-MM-DD。
 * 使用本地 getFullYear/getMonth/getDate，避免 toISOString() 的 UTC 偏移问题。
 * @param {Date} date
 * @returns {string}
 */
function formatLocalDay(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 把任意受支持的日期形态解析为 Date；无法解析返回 null。
 * @param {DateLike} value
 * @returns {Date|null}
 */
function toDate(value) {
  if (value == null || value === '') return null
  try {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? new Date(value) : null
    }
    const date = value instanceof Date ? value : new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  } catch {
    return null
  }
}

/**
 * 计算热力图窗口的起始日（window 内最早那天的本地零点）。
 * 结束日为 `now` 所在周的周六，起始日 = 结束日往前 (weeks*7 - 1) 天，
 * 再回退到那一周的周日，使列数与周对齐。
 * @param {Date} now
 * @param {number} weeks
 * @returns {Date}
 */
function getWindowStart(now, weeks) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // 回退到本周周日（getDay(): 0=周日）
  const endSunday = new Date(end.getTime() - end.getDay() * MS_PER_DAY)
  // 起始 = 最后一个周日往前 (weeks-1) 周
  return new Date(endSunday.getTime() - (weeks - 1) * DAYS_PER_WEEK * MS_PER_DAY)
}

/**
 * 根据当天活动数与最大值，映射到 0-4 的灰阶层级。
 * 0 表示无活动；1-4 为由浅到深的四档灰度。
 * @param {number} count
 * @param {number} maxCount
 * @returns {number}
 */
function toLevel(count, maxCount) {
  if (count <= 0) return 0
  if (maxCount <= 1) return 4
  // 均匀分成 4 档：1..maxCount -> 1..4
  return Math.max(1, Math.min(4, Math.ceil((count / maxCount) * 4)))
}

/**
 * 构建文章活动日历。
 * @param {Array<{publishDate?: DateLike, lastEditedDate?: DateLike}>} posts 文章列表
 * @param {{ weeks?: number, now?: DateLike }} [options]
 * @returns {ActivityCalendar}
 */
function buildActivityCalendar(posts = [], options = {}) {
  const list = Array.isArray(posts) ? posts : []
  const weeks = Number.isFinite(options.weeks) && options.weeks > 0
    ? options.weeks
    : DEFAULT_WEEKS
  const now = toDate(options.now) || new Date()

  const start = getWindowStart(now, weeks)
  const totalCells = weeks * DAYS_PER_WEEK

  // key: YYYY-MM-DD -> Set(文章标识)，实现同日同文去重
  /** @type {Map<string, Set<string>>} */
  const buckets = new Map()

  const startKey = formatLocalDay(start)
  const endKey = formatLocalDay(new Date(start.getTime() + (totalCells - 1) * MS_PER_DAY))

  list.forEach((post, index) => {
    if (!post) return
    const identity = post.id != null ? `id:${post.id}` : `idx:${index}`

    for (const field of ['publishDate', 'lastEditedDate']) {
      const date = toDate(post[field])
      if (!date) continue
      const key = formatLocalDay(date)
      // 只统计窗口内的日期
      if (key < startKey || key > endKey) continue
      let set = buckets.get(key)
      if (!set) {
        set = new Set()
        buckets.set(key, set)
      }
      set.add(identity)
    }
  })

  /** @type {ActivityDay[]} */
  const days = []
  let maxCount = 0
  let total = 0

  for (let i = 0; i < totalCells; i++) {
    const day = new Date(start.getTime() + i * MS_PER_DAY)
    const key = formatLocalDay(day)
    const count = buckets.get(key)?.size || 0
    if (count > maxCount) maxCount = count
    total += count
    days.push({ date: key, count, level: 0 })
  }

  // 第二遍填充 level（依赖全局 maxCount）
  for (const day of days) {
    day.level = toLevel(day.count, maxCount)
  }

  return {
    days,
    total,
    range: { start: startKey, end: endKey },
    maxCount
  }
}

export {
  buildActivityCalendar,
  toDate,
  formatLocalDay,
  toLevel
}
