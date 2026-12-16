import {
  buildActivityCalendar,
  toDate,
  formatLocalDay,
  toLevel
} from '@/lib/utils/postActivity'

const NOW = new Date(2026, 11, 16) // 2026-12-16 本地时间

describe('postActivity helpers', () => {
  describe('toDate', () => {
    it('accepts Date, ISO string and millisecond timestamp', () => {
      const expected = '2026-12-16'
      expect(formatLocalDay(toDate(new Date(2026, 11, 16)))).toBe(expected)
      // 使用本地正午、不带时区标记的字符串，避免跨时区 CI 上日期偏移
      expect(formatLocalDay(toDate('2026-12-16T12:00:00'))).toBe(expected)
      expect(formatLocalDay(toDate(new Date(2026, 11, 16).getTime()))).toBe(expected)
    })

    it('returns null for invalid values', () => {
      expect(toDate(null)).toBeNull()
      expect(toDate('')).toBeNull()
      expect(toDate('not-a-date')).toBeNull()
      expect(toDate(NaN)).toBeNull()
    })
  })

  describe('toLevel', () => {
    it('maps counts to 0-4 gray levels', () => {
      expect(toLevel(0, 5)).toBe(0)
      expect(toLevel(1, 4)).toBe(1)
      expect(toLevel(2, 4)).toBe(2)
      expect(toLevel(4, 4)).toBe(4)
      expect(toLevel(9, 9)).toBe(4)
    })

    it('returns 4 for any positive count when max is 1 or less', () => {
      expect(toLevel(1, 1)).toBe(4)
      expect(toLevel(1, 0)).toBe(4)
    })
  })

  describe('buildActivityCalendar', () => {
    it('produces a rolling grid of weeks*7 cells with correct range', () => {
      const cal = buildActivityCalendar([], { weeks: 53, now: NOW })
      expect(cal.days).toHaveLength(53 * 7)
      expect(cal.total).toBe(0)
      expect(cal.maxCount).toBe(0)
      // 结束日为 now 所在周的周六：2026-12-19
      expect(cal.range.end).toBe('2026-12-19')
      // 起始日为 53 周前的周日
      expect(cal.range.start).toBe('2025-12-14')
      expect(cal.days.every(d => d.level === 0)).toBe(true)
    })

    it('counts publishDate and lastEditedDate, dedup by post per day', () => {
      const posts = [
        // 同一天既发布又更新 -> 只算 1
        {
          id: 'a',
          publishDate: new Date(2026, 11, 10).getTime(),
          lastEditedDate: new Date(2026, 11, 10)
        },
        // 另一天只更新（本地时间字符串，避免跨时区偏移）
        { id: 'b', lastEditedDate: '2026-12-11T12:00:00' },
        // 同一天两篇不同文章 -> 算 2
        { id: 'c', publishDate: new Date(2026, 11, 12) },
        { id: 'd', publishDate: new Date(2026, 11, 12) }
      ]
      const cal = buildActivityCalendar(posts, { weeks: 53, now: NOW })
      const byDate = Object.fromEntries(cal.days.map(d => [d.date, d.count]))

      expect(byDate['2026-12-10']).toBe(1)
      expect(byDate['2026-12-11']).toBe(1)
      expect(byDate['2026-12-12']).toBe(2)
      expect(cal.maxCount).toBe(2)
      expect(cal.total).toBe(4)
      // 有活动的日子 level > 0，最高计数那天 level 为 4
      const dec12 = cal.days.find(d => d.date === '2026-12-12')
      expect(dec12.level).toBe(4)
      const dec10 = cal.days.find(d => d.date === '2026-12-10')
      expect(dec10.level).toBeGreaterThan(0)
    })

    it('excludes posts outside the rolling window and skips invalid dates', () => {
      const posts = [
        { id: 'old', publishDate: new Date(2020, 0, 1) },
        { id: 'future', publishDate: new Date(2030, 0, 1) },
        { id: 'bad', publishDate: 'invalid', lastEditedDate: NaN },
        { id: 'ok', publishDate: new Date(2026, 11, 15) }
      ]
      const cal = buildActivityCalendar(posts, { weeks: 53, now: NOW })
      expect(cal.total).toBe(1)
      const ok = cal.days.find(d => d.date === '2026-12-15')
      expect(ok.count).toBe(1)
    })

    it('handles empty and null posts without throwing', () => {
      expect(() => buildActivityCalendar(null, { now: NOW })).not.toThrow()
      expect(buildActivityCalendar(null, { now: NOW }).total).toBe(0)
      expect(buildActivityCalendar(undefined, { now: NOW }).days).toHaveLength(371)
    })

    it('falls back to default weeks when an invalid value is given', () => {
      const cal = buildActivityCalendar([], { weeks: -5, now: NOW })
      expect(cal.days).toHaveLength(53 * 7)
    })
  })
})
