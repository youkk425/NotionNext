/**
 * 站点外观模式（浅色 / 深色）统一解析
 *
 * localStorage['appearance-mode'] 四种取值：
 * - time  跟随访客【本地时间】：日落后深色、日出后浅色（endspace 默认）。
 *         用 new Date().getHours() 取浏览器所在时区，全球访客各自按
 *         当地时间切换，不受部署平台（Vercel UTC）服务器时区影响。
 * - auto  跟随操作系统 prefers-color-scheme
 * - light 手动锁定浅色
 * - dark  手动锁定深色
 *
 * localStorage['appearance-sunrise' / 'appearance-sunset']：
 * time 模式的昼夜边界（0-23 整数小时），未设置时回退 blog.config.js 的
 * APPEARANCE_DARK_TIME（默认 [18, 6]，即 18:00 入夜、06:00 天明）。
 *
 * 优先级：URL ?mode= > appearance-mode > 旧版 darkMode 键 > 站点默认。
 *
 * ⚠ pages/_document.js 的首屏防闪烁脚本内联了一份等价判定逻辑
 *   （构建期注入字符串、无法 import 本模块），改判定规则必须两处同步。
 */
import BLOG from '@/blog.config'

export const APPEARANCE_MODE_KEY = 'appearance-mode'
export const APPEARANCE_MODES = ['time', 'auto', 'light', 'dark']
export const SUNRISE_KEY = 'appearance-sunrise'
export const SUNSET_KEY = 'appearance-sunset'

/** 站点级默认模式（可用 NEXT_PUBLIC_APPEARANCE_MODE 显式覆盖） */
export function getDefaultMode() {
  if (APPEARANCE_MODES.includes(BLOG.APPEARANCE_MODE)) {
    return BLOG.APPEARANCE_MODE
  }
  if (BLOG.THEME === 'endspace') return 'time'
  // 'light' 为 APPEARANCE 出厂值、不作显式覆盖；全局锁定请设 NEXT_PUBLIC_APPEARANCE_MODE
  return BLOG.APPEARANCE === 'dark' || BLOG.APPEARANCE === 'auto'
    ? BLOG.APPEARANCE
    : 'light'
}

/** 系统是否偏好深色（服务端恒为 false） */
export function systemPrefersDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/**
 * 指定小时是否处于夜间
 * @param {number} hour 0-23
 * @param {{sunrise?: number, sunset?: number, darkTime?: [number, number]|false}} opts
 * @returns {boolean|null} null = 没有任何时段规则
 */
export function isNightHour(hour, opts = {}) {
  const { sunrise, sunset } = opts
  if (Number.isInteger(sunrise) && Number.isInteger(sunset)) {
    // sunrise/sunset 是【白昼窗口】：[sunrise, sunset) 为白天、之外为夜间
    if (sunrise === sunset) return null // 退化窗口=无规则，与 _document 脚本一致（退回系统偏好）
    const inDay =
      sunrise < sunset
        ? hour >= sunrise && hour < sunset
        : hour >= sunrise || hour < sunset
    return !inDay
  }
  const darkTime =
    opts.darkTime === undefined ? BLOG.APPEARANCE_DARK_TIME : opts.darkTime
  if (!Array.isArray(darkTime) || darkTime.length !== 2) return null
  const [start, end] = darkTime
  if (start === end) return false
  return start > end ? hour >= start || hour < end : hour >= start && hour < end
}

/** 读取用户自定义昼夜边界；未自定义时对应字段为 undefined */
export function getDayBounds() {
  if (typeof window === 'undefined') return {}
  const sunrise = parseInt(window.localStorage.getItem(SUNRISE_KEY), 10)
  const sunset = parseInt(window.localStorage.getItem(SUNSET_KEY), 10)
  return {
    sunrise: Number.isInteger(sunrise) ? sunrise : undefined,
    sunset: Number.isInteger(sunset) ? sunset : undefined
  }
}

/** 保存自定义昼夜边界（0-23 整数小时） */
export function setDayBounds(sunrise, sunset) {
  window.localStorage.setItem(SUNRISE_KEY, String(sunrise))
  window.localStorage.setItem(SUNSET_KEY, String(sunset))
}

/** 读取当前外观模式（含默认值与非法值回退） */
export function getAppearanceMode() {
  if (typeof window === 'undefined') return getDefaultMode()
  const stored = window.localStorage.getItem(APPEARANCE_MODE_KEY)
  return APPEARANCE_MODES.includes(stored) ? stored : getDefaultMode()
}

/**
 * 保存外观模式并同步旧版 darkMode 键：
 * 锁定 light/dark 时镜像写入（其他主题的手动开关读到一致状态），
 * 切回 time/auto 时清除，避免历史手动值压制自动判定。
 */
export function setAppearanceMode(mode) {
  if (!APPEARANCE_MODES.includes(mode) || typeof window === 'undefined') return
  window.localStorage.setItem(APPEARANCE_MODE_KEY, mode)
  if (mode === 'light' || mode === 'dark') {
    window.localStorage.setItem('darkMode', mode)
  } else {
    window.localStorage.removeItem('darkMode')
  }
}

/** 按模式解析最终是否深色 */
export function resolveIsDark(mode, opts = {}) {
  if (mode === 'light') return false
  if (mode === 'dark') return true
  if (mode === 'auto') return systemPrefersDark()
  // time：无任何时段配置时退回系统偏好
  const night = isNightHour(new Date().getHours(), opts)
  return night === null ? systemPrefersDark() : night
}

/** 解析当前模式并写回 <html> class，返回 { mode, dark } */
export function syncAppearance() {
  const mode = getAppearanceMode()
  const dark = resolveIsDark(mode, getDayBounds())
  const html = document.documentElement
  html.classList.remove(dark ? 'light' : 'dark')
  html.classList.add(dark ? 'dark' : 'light')
  return { mode, dark }
}
