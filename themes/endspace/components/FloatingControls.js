import { useState, useEffect, useRef, useCallback } from 'react'
import throttle from 'lodash.throttle'
import { uuidToId } from 'notion-utils'
import { IconClock, IconListTree, IconArrowUp, IconX, IconMessage, IconMoon, IconSettings, IconSun, IconSunset } from '@tabler/icons-react'
import { SideBar } from './SideBar'
import { siteConfig } from '@/lib/config'
import {
  APPEARANCE_MODES,
  APPEARANCE_MODE_KEY,
  getAppearanceMode,
  getDayBounds,
  getDefaultMode,
  setAppearanceMode,
  setDayBounds,
  syncAppearance
} from '@/lib/appearance'
import CONFIG from '../config'

// 外观模式元信息（胶囊按钮图标 / 面板选项），点击胶囊按钮打开选择面板
const MODE_META = {
  time: { icon: IconSunset, label: 'Local Time', hint: 'dark after dusk' },
  auto: { icon: IconSettings, label: 'System', hint: 'follow OS' },
  light: { icon: IconSun, label: 'Light', hint: 'always day' },
  dark: { icon: IconMoon, label: 'Dark', hint: 'always night' }
}

/**
 * FloatingControls Component
 * Consolidates Recent Logs, TOC, and ScrollToTop into a single capsule widget.
 */
const FloatingControls = ({ toc, ...props }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState(null) // 'logs' | 'toc' | 'appearance'
  const [percent, setPercent] = useState(0)
  const [activeSection, setActiveSection] = useState(null)
  const ENABLE_APPEARANCE = siteConfig(
    'ENDSPACE_APPEARANCE_TOGGLE',
    true,
    CONFIG
  )
  const [appearance, setAppearance] = useState({ mode: 'time', dark: false })
  
  // -- TOC Logic --
  useEffect(() => {
    window.addEventListener('scroll', updateProgress)
    window.addEventListener('scroll', actionSectionScrollSpy)
    return () => {
        window.removeEventListener('scroll', updateProgress)
      window.removeEventListener('scroll', actionSectionScrollSpy)
    }
  }, [])

  const updateProgress = () => {
    const scrollTop = window.scrollY
    const docHeight = document.documentElement.scrollHeight - window.innerHeight
    const p = docHeight > 0 ? Math.min((scrollTop / docHeight) * 100, 100) : 0
    setPercent(p)
  }

  const actionSectionScrollSpy = useCallback(
    throttle(() => {
      const sections = document.getElementsByClassName('notion-h')
      let prevBBox = null
      let currentSectionId = activeSection
      for (let i = 0; i < sections.length; ++i) {
        const section = sections[i]
        if (!section || !(section instanceof Element)) continue
        if (!currentSectionId) {
          currentSectionId = section.getAttribute('data-id')
        }
        const bbox = section.getBoundingClientRect()
        const prevHeight = prevBBox ? bbox.top - prevBBox.bottom : 0
        const offset = Math.max(150, prevHeight / 4)
        if (bbox.top - offset < 0) {
          currentSectionId = section.getAttribute('data-id')
          prevBBox = bbox
          continue
        }
        break
      }
      setActiveSection(currentSectionId)
    }, 200),
    []
  )

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const toggleDrawer = (tab) => {
    if (isOpen && activeTab === tab) {
      setIsOpen(false)
      setActiveTab(null)
    } else {
      setIsOpen(true)
      setActiveTab(tab)
    }
  }

  // -- Appearance Logic --
  // 首屏深浅色已由 pages/_document.js 内联脚本定调；运行期在这里对表：
  // 60s 轮询跨过昼夜边界自动切换、监听系统偏好、切回前台时校正
  useEffect(() => {
    if (!ENABLE_APPEARANCE) return undefined
    const refresh = () => setAppearance(syncAppearance())
    // 首访写入站点默认模式（endspace = time），与 _document 脚本判定一致
    if (!window.localStorage.getItem(APPEARANCE_MODE_KEY)) {
      setAppearanceMode(getDefaultMode())
    }
    refresh()
    const timer = setInterval(() => {
      const mode = getAppearanceMode()
      if (mode === 'time' || mode === 'auto') refresh()
    }, 60 * 1000)
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const onSystem = () => {
      if (getAppearanceMode() === 'auto') refresh()
    }
    mq?.addEventListener?.('change', onSystem)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      mq?.removeEventListener?.('change', onSystem)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ENABLE_APPEARANCE])

  const pickThemeMode = mode => {
    setAppearanceMode(mode)
    setAppearance(syncAppearance())
  }

  // time 模式实际使用的昼夜边界（用户自定义优先，其次站点 APPEARANCE_DARK_TIME）
  const currentBounds = () => {
    const custom = getDayBounds()
    const siteDefault = siteConfig('APPEARANCE_DARK_TIME', [18, 6])
    return {
      sunrise: Number.isInteger(custom.sunrise)
        ? custom.sunrise
        : siteDefault?.[1] ?? 6,
      sunset: Number.isInteger(custom.sunset)
        ? custom.sunset
        : siteDefault?.[0] ?? 18
    }
  }
  const bounds = currentBounds()

  // ±1 小时：日出/日落同时平移，保持白昼时长不变
  const nudgeDayBounds = delta => {
    const clamp = v => Math.max(0, Math.min(23, v + delta))
    const sunrise = clamp(bounds.sunrise)
    const sunset = clamp(bounds.sunset)
    if (sunrise === sunset) return
    setDayBounds(sunrise, sunset)
    setAppearance(syncAppearance())
  }

  // Common Button Style (Double Circle)
  const ControlBtn = ({ icon: Icon, onClick, active, label, showPercent, iconClassName = 'text-[var(--endspace-text-primary)]', iconSize = 20 }) => (
    <button
      onClick={onClick}
      className="w-10 h-10 rounded-full bg-white flex items-center justify-center p-1 cursor-pointer group shadow-lg transition-transform active:scale-95"
      aria-label={label}
      title={label}
    >
      <div 
        className={`w-full h-full rounded-full flex items-center justify-center transition-colors duration-200 ${
            active ? 'bg-[#FBFB46]' : 'bg-transparent group-hover:bg-[#FBFB46]'
        }`}
      >
        {showPercent ? (
            <div className="relative w-full h-full flex items-center justify-center">
                <span className={`text-[10px] font-bold font-mono ${active ? 'text-black hidden' : 'text-gray-600 group-hover:hidden'}`}>
                    {Math.round(percent)}%
                </span>
                <Icon size={iconSize} stroke={2} className={`${active ? 'text-black' : `${iconClassName} group-hover:text-black`} ${active ? 'block' : 'hidden group-hover:block'}`} />
            </div>
        ) : (
            <Icon size={iconSize} stroke={2} className={active ? 'text-black' : `${iconClassName} group-hover:text-black`} />
        )}
      </div>
    </button>
  )

  return (
    <>
      {/* Container: Fixed Bottom Right */
      /* Note: Parent must allow fixed child to escape if needed, but fixed-in-fixed usually works for viewport. */
      /* We use a fragment or simple div to hold the buttons, and put the drawer as a sibling or just rely on fixed positioning. */
      /* Actually, to ensure proper z-indexing, let's keep them siblings. */}
      
      {/* The Drawer (Mobile Sheet / Desktop Popover) */}
      <div
        className={`
            transition-all duration-300 ease-out bg-[var(--endspace-bg-primary)] border-[var(--endspace-border-base)] shadow-2xl overflow-hidden
            
            /* Mobile Styles: Bottom Sheet */
            fixed bottom-0 left-0 right-0 w-full rounded-t-2xl border-t z-40
            ${isOpen ? 'translate-y-0 opacity-100 visible' : 'translate-y-full opacity-0 invisible'}

            /* Desktop Styles: Floating Card (Left of buttons) */
            lg:fixed lg:bottom-8 lg:right-20 lg:left-auto lg:w-80 lg:rounded-xl lg:border lg:h-auto lg:max-h-[70vh]
            lg:max-w-[calc(100vw-2rem)]
            ${isOpen ? 'lg:translate-y-0 lg:opacity-100 lg:visible' : 'lg:translate-y-0 lg:translate-x-4 lg:opacity-0 lg:invisible'}
        `}
        style={{
            /* Mobile Height Limit */
            maxHeight: '70vh', 
        }}
      >
             {/* Header */}
             <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--endspace-border-base)] bg-[var(--endspace-bg-primary)] shrinking-0">
                <h3 className="font-bold text-sm uppercase flex items-center gap-2 text-[var(--endspace-text-primary)]">
                    {activeTab === 'toc' ? (
                        <>
                            <IconListTree size={16} className="text-[var(--endspace-text-primary)]" />
                            <span>Table of Contents</span>
                        </>
                    ) : activeTab === 'appearance' ? (
                        <>
                            <IconSunset size={16} className="text-[var(--endspace-text-primary)]" />
                            <span>Appearance</span>
                        </>
                    ) : (
                        <>
                            <IconClock size={16} className="text-[var(--endspace-text-primary)]" />
                            <span>Recent Logs</span>
                        </>
                    )}
                </h3>
                <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-[var(--endspace-text-primary)]">
                    <IconX size={18} />
                </button>
             </div>

             {/* Content Area */}
             <div 
                className="overflow-y-auto p-4 pb-24 lg:pb-4 flex-1" 
                style={{ scrollbarWidth: 'thin' }}
             >
                {activeTab === 'toc' && (
                    <nav className="space-y-1">
                        {toc && toc.map(t => {
                             const id = uuidToId(t.id)
                             const isActive = activeSection === id
                             return (
                                <a
                                  key={id}
                                  href={`#${id}`}
                                  className={`block py-1 text-xs transition-colors rounded px-2 -mx-2 ${isActive ? 'text-[var(--endspace-text-primary)] font-bold bg-[#FBFB46]/10' : 'text-[var(--endspace-text-secondary)] hover:text-[var(--endspace-text-primary)] hover:bg-[var(--endspace-bg-secondary)]'}`}
                                  style={{ paddingLeft: `${(t.indentLevel || 0) * 12 + 8}px` }}
                                  onClick={() => {
                                      // Optional: Close on click for mobile?
                                      // setIsOpen(false) 
                                  }}
                                >
                                    {t.text}
                                </a>
                             )
                        })}
                    </nav>
                )}
                {activeTab === 'logs' && (
                    <SideBar {...props} showTitle={false} />
                )}

                {activeTab === 'appearance' && ENABLE_APPEARANCE && (
                    <div className="space-y-1">
                        {APPEARANCE_MODES.map(mode => {
                            const meta = MODE_META[mode]
                            const Icon = meta.icon
                            const active = appearance.mode === mode
                            return (
                                <button
                                    key={mode}
                                    onClick={() => pickThemeMode(mode)}
                                    className={`flex w-full items-center gap-2 rounded px-2 py-2 text-xs transition-colors ${
                                        active
                                            ? 'bg-[#FBFB46]/10 font-bold text-[var(--endspace-text-primary)]'
                                            : 'text-[var(--endspace-text-secondary)] hover:bg-[var(--endspace-bg-secondary)] hover:text-[var(--endspace-text-primary)]'
                                    }`}
                                >
                                    <Icon size={16} stroke={2} />
                                    <span>{meta.label}</span>
                                    <span className="ml-auto text-[10px] opacity-60">
                                        {meta.hint}
                                    </span>
                                </button>
                            )
                        })}

                        {appearance.mode === 'time' && (
                            <div className="flex items-center justify-between gap-2 rounded bg-[var(--endspace-bg-secondary)] px-2 py-1.5 text-[10px] text-[var(--endspace-text-secondary)]">
                                <span>
                                    Day {String(bounds.sunrise).padStart(2, '0')}:00 · Night{' '}
                                    {String(bounds.sunset).padStart(2, '0')}:00
                                </span>
                                <span className="flex gap-1">
                                    <button
                                        onClick={() => nudgeDayBounds(-1)}
                                        aria-label="Shift day/night earlier"
                                        className="w-5 h-5 rounded bg-[var(--endspace-bg-primary)] text-[var(--endspace-text-primary)] hover:bg-[#FBFB46]"
                                    >
                                        −
                                    </button>
                                    <button
                                        onClick={() => nudgeDayBounds(1)}
                                        aria-label="Shift day/night later"
                                        className="w-5 h-5 rounded bg-[var(--endspace-bg-primary)] text-[var(--endspace-text-primary)] hover:bg-[#FBFB46]"
                                    >
                                        +
                                    </button>
                                </span>
                            </div>
                        )}

                        <p className="px-2 pt-1 text-[10px] leading-relaxed text-[var(--endspace-text-secondary)] opacity-70">
                            Day/Night follows each visitor&apos;s own clock.
                        </p>
                    </div>
                )}
             </div>
      </div>

      {/* The Controls (Buttons) */}
      <div className="fixed right-4 bottom-8 z-50 flex flex-col items-end gap-2 pointer-events-none">
        {/* Capsule */}
        <div className="bg-gray-400/80 backdrop-blur-sm p-1.5 rounded-full shadow-lg flex flex-row lg:flex-col gap-3 pointer-events-auto">
             {/* LOGS */}
             <ControlBtn 
                icon={IconClock} 
                label="Recent Logs" 
                active={activeTab === 'logs'}
                onClick={() => toggleDrawer('logs')}
                iconSize={24}
             />

             {/* TOC - Only on Article Pages */}
             {toc && toc.length > 0 && (
                 <ControlBtn 
                    icon={IconListTree} 
                    label="Table of Contents" 
                    active={activeTab === 'toc'}
                    onClick={() => toggleDrawer('toc')}
                    showPercent={true}
                    iconClassName="text-[var(--endspace-text-secondary)]"
                    iconSize={28}
                 />
             )}

             {/* APPEARANCE */}
             {ENABLE_APPEARANCE && (
               <ControlBtn
                 icon={MODE_META[appearance.mode]?.icon || IconSunset}
                 label={`Appearance: ${MODE_META[appearance.mode]?.label || 'Local Time'}`}
                 active={isOpen && activeTab === 'appearance'}
                 onClick={() => toggleDrawer('appearance')}
               />
             )}

             {/* Comments - Only on Article Pages (approximated by TOC presence) */}
             {toc && toc.length > 0 && (
                 <ControlBtn 
                    icon={IconMessage} 
                    label="Jump to Comments" 
                    onClick={() => {
                        const comments = document.getElementById('comments')
                        if (comments) {
                            comments.scrollIntoView({ behavior: 'smooth' })
                        }
                    }}
                 />
             )}

             {/* Scroll To Top */}
             <ControlBtn 
                icon={IconArrowUp} 
                label="Scroll To Top" 
                onClick={handleScrollToTop}
             />
        </div>
      </div>
    </>
  )
}

export default FloatingControls
