'use client'

import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import { buildActivityCalendar, toDate } from '@/lib/utils/postActivity'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import CONFIG from '../config'

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']
const MONTH_NAMES_ZH = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * 解析 YYYY-MM-DD-> Date（本地零点），用于取月份。
 * @param {string} key
 * @returns {Date}
 */
function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * 中文图注文案：YYYY 年 M 月 D 日。
 * @param {string} key
 * @param {boolean} en
 */
function formatCaptionDate(key, en) {
  const d = parseDay(key)
  if (en) return `${MONTH_NAMES_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`
}

/**
 * Homepage Activity Heatmap
 * 纯黑白灰的「文章更新足迹」热力图，作为首页横幅的一部分。
 * - 每格 = 一天，灰度深浅 = 当天发布/更新的文章数（同文同日去重）。
 * - 滚动最近 12 个月（53 周 × 7 行）。
 * - 无色彩、无图标，仅靠灰阶层次、字重对比与负空间构建视觉。
 */
export function ActivityHeatmap({ posts = [] }) {
  // tooltip 状态：记录被 hover 的格子索引与其视口坐标。
  // 用 portal 渲染到 body 并 fixed 定位，避免被网格的 overflow-x:auto 祖先裁剪。
  const [hovered, setHovered] = useState(null) // { index, x, y }
  const global = useGlobal() || {}
  const { NOTION_CONFIG } = global
  // 优先用全局 lang，兜底走配置；保证 SSR 与客户端一致
  const lang = global.lang || siteConfig('LANG', 'zh-CN', NOTION_CONFIG)
  const en = String(lang).toLowerCase().startsWith('en')

  // 以「最近一次文章活动日期」为窗口锚点，而非 new Date()：
  // 页面是 SSG 构建的，若用当前时间会在服务端/客户端产生不同的 53 周窗口，
  // 进而引发 hydration 不匹配。数据中最晚的活动日是确定的，可安全复现。
  const anchor = useMemo(() => {
    let latest = null
    for (const post of posts || []) {
      for (const field of ['publishDate', 'lastEditedDate']) {
        const d = toDate(post?.[field])
        if (d && (!latest || d.getTime() > latest.getTime())) latest = d
      }
    }
    return latest
  }, [posts])

  const calendar = useMemo(
    () => buildActivityCalendar(posts, anchor ? { now: anchor } : undefined),
    [posts, anchor]
  )

  const showTooltip = useCallback((index, el) => {
    if (!el) return
    const rect = el.getBoundingClientRect()
    // fixed 定位用视口坐标；x 居中于格子，并留出 8px 视口边距防止贴边溢出
    const x = Math.min(Math.max(rect.left + rect.width / 2, 8), window.innerWidth - 8)
    // y 留出下限，避免首行格子的 tooltip 顶到视口上沿被截断
    const y = Math.max(rect.top, 44)
    setHovered({ index, x, y })
  }, [])

  const clearTooltip = useCallback(() => setHovered(null), [])

  // 页面/容器滚动会让已记录的视口坐标失效，滚动时清除 tooltip
  useEffect(() => {
    if (hovered === null) return undefined
    window.addEventListener('scroll', clearTooltip, true)
    window.addEventListener('resize', clearTooltip)
    return () => {
      window.removeEventListener('scroll', clearTooltip, true)
      window.removeEventListener('resize', clearTooltip)
    }
  }, [hovered, clearTooltip])

  // 月份标签：每一列（周）的首行，若该周跨月则在该周第一次出现的月份打标签。
  const monthLabels = useMemo(() => {
    const labels = []
    let lastMonth = -1
    for (let w = 0; w < 53; w++) {
      const firstDay = calendar.days[w * 7]
      if (!firstDay) continue
      const month = parseDay(firstDay.date).getMonth()
      if (month !== lastMonth) {
        labels.push({ week: w, name: (en ? MONTH_NAMES_EN : MONTH_NAMES_ZH)[month] })
        lastMonth = month
      }
    }
    return labels
  }, [calendar.days, en])

  const { total, range } = calendar

  // 无任何可确定的活动数据时，渲染纯静态占位，避免依赖当前时间导致 hydration 不一致
  if (!anchor) {
    return (
      <section className="tech-text text-[11px] tracking-widest text-[var(--endspace-text-muted)]">
        {en ? 'NO ACTIVITY DATA' : '暂无更新足迹数据'}
      </section>
    )
  }

  const hoveredDay = hovered !== null ? calendar.days[hovered.index] : null

  return (
    <>
    <section
      aria-label={en ? 'Article activity heatmap' : '文章更新足迹热力图'}
      style={{
        '--hm-l0': 'var(--endspace-bg-surface)',
        '--hm-l1': 'var(--endspace-border-base)',
        '--hm-l2': 'var(--endspace-text-muted)',
        '--hm-l3': 'var(--endspace-text-secondary)',
        '--hm-l4': 'var(--endspace-text-primary)'
      }}
    >
      {/* 顶部：左=标语，右=统计数字，靠字重与灰阶拉开层次 */}
      <div className="flex flex-wrap items-end justify-between gap-2 mb-5">
        <div className="tech-text text-[var(--endspace-text-secondary)] text-[11px] md:text-xs tracking-[0.25em]">
          {en ? 'CONTRIBUTION ACTIVITY' : '更新足迹'}
        </div>
        <div className="flex items-baseline gap-2">
          <span
            className="tech-num font-bold leading-none text-[var(--endspace-text-primary)]"
            style={{ fontSize: '1.75rem' }}
          >
            {total.toLocaleString()}
          </span>
          <span className="tech-text text-[10px] text-[var(--endspace-text-muted)] tracking-widest">
            {en ? 'ENTRIES' : '次更新'}
          </span>
        </div>
      </div>

      {/* 月份标签行：与 53 列对齐，负空间留白 */}
      <div className="relative mb-2 ml-8 h-4 overflow-hidden" aria-hidden="true">
        {monthLabels.map(({ week, name }) => (
          <span
            key={`${week}-${name}`}
            className="tech-text absolute text-[9px] text-[var(--endspace-text-muted)] whitespace-nowrap"
            style={{ left: `calc(${week} * (var(--hm-cell) + var(--hm-gap)))` }}
          >
            {name}
          </span>
        ))}
      </div>

      {/* 主体：7 行 × 53 列，列优先填充（与 GitHub 一致） */}
      <div className="flex items-start gap-2 overflow-x-auto pb-1">
        {/* 星期标签（日/一/三/五，与 GitHub 的间隔显示一致） */}
        <div
          className="tech-text shrink-0 text-[9px] text-[var(--endspace-text-muted)] flex flex-col justify-between"
          style={{ height: 'calc(7 * var(--hm-cell) + 6 * var(--hm-gap))' }}
          aria-hidden="true"
        >
          {WEEKDAY_LABELS.map((label, i) => (
            <span key={label} className="leading-none" style={{ height: 'var(--hm-cell)' }}>
              {i % 2 === 0 ? label : ''}
            </span>
          ))}
        </div>

        <div
          className="grid shrink-0"
          style={{
            gridTemplateRows: 'repeat(7, var(--hm-cell))',
            gridAutoFlow: 'column',
            gridAutoColumns: 'var(--hm-cell)',
            gap: 'var(--hm-gap)'
          }}
        >
          {calendar.days.map((day, index) => (
            <button
              type="button"
              key={day.date}
              aria-label={`${day.date} · ${day.count} ${en ? 'entries' : '次活动'}`}
              className="rounded-[2px] transition-opacity duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--endspace-text-primary)]"
              style={{
                width: 'var(--hm-cell)',
                height: 'var(--hm-cell)',
                background: `var(--hm-l${day.level})`,
                opacity: hovered !== null && hovered.index !== index ? 0.55 : 1
              }}
              onMouseEnter={e => showTooltip(index, e.currentTarget)}
              onMouseLeave={clearTooltip}
              onFocus={e => showTooltip(index, e.currentTarget)}
              onBlur={clearTooltip}
            />
          ))}
        </div>
      </div>

      {/* 图注 + 图例：与参考图一致的极简脚注 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--endspace-border-base)] pt-3">
        <p className="tech-text text-[10px] text-[var(--endspace-text-secondary)] tracking-wide m-0">
          {en ? 'Fig. 1' : '图 1'}{' · '}
          <span className="font-bold text-[var(--endspace-text-primary)]">
            {total.toLocaleString()} {en ? 'contributions' : '次更新'}
          </span>
          {' · '}{formatCaptionDate(range.start, en)} — {formatCaptionDate(range.end, en)}
        </p>
        <div className="flex items-center gap-1.5 tech-text text-[9px] text-[var(--endspace-text-muted)]">
          <span>{en ? 'Less' : '少'}</span>
          {[0, 1, 2, 3, 4].map(level => (
            <span
              key={level}
              className="rounded-[2px]"
              style={{ width: 10, height: 10, background: `var(--hm-l${level})` }}
            />
          ))}
          <span>{en ? 'More' : '多'}</span>
        </div>
      </div>

      {/* 尺寸变量：单元格与间距，桌面稍大、移动端收紧；纯尺寸不含颜色 */}
      <style jsx>{`
        section {
          --hm-cell: 11px;
          --hm-gap: 3px;
        }
        @media (max-width: 640px) {
          section {
            --hm-cell: 9px;
            --hm-gap: 2px;
          }
        }
      `}</style>
    </section>

    {/* tooltip 通过 portal 挂到 body，fixed 定位，彻底脱离网格的 overflow 裁剪与层叠限制 */}
    {typeof document !== 'undefined' && hoveredDay && createPortal(
      <span
        role="tooltip"
        className="pointer-events-none fixed z-50 whitespace-nowrap px-2 py-1 text-[10px] leading-tight shadow-sm"
        style={{
          left: hovered.x,
          top: hovered.y,
          transform: 'translate(-50%, calc(-100% - 6px))',
          // 固定中性对比色：portal 在 body 下，拿不到 #theme-endspace 作用域内的深色变量
          background: '#18181b',
          color: '#fafafa'
        }}
      >
        {formatCaptionDate(hoveredDay.date, en)} · {hoveredDay.count} {en ? 'entries' : '次活动'}
      </span>,
      document.body
    )}
    </>
  )
}

export default ActivityHeatmap
