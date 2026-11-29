// eslint-disable-next-line @next/next/no-document-import-in-page
import BLOG from '@/blog.config'
import Document, { Head, Html, Main, NextScript } from 'next/document'
import { getDefaultMode } from '@/lib/appearance'

const isLocalFontAwesome = BLOG.FONT_AWESOME?.startsWith(
  '/vendor/fontawesome/'
)

// 首屏防闪烁脚本：React 挂载前同步设定 <html> 的深浅色 class
// 判定规则与 lib/appearance.js 同步维护：
// appearance-mode（time/auto/light/dark）> 旧版 darkMode 手动记录 > 站点默认模式
// time 模式取浏览器 new Date()，即访客本地时区，全球各自按当地时间切换
const darkTimeRange = Array.isArray(BLOG.APPEARANCE_DARK_TIME)
  ? BLOG.APPEARANCE_DARK_TIME
  : null
const darkModeScript = `
(function() {
  var stored = localStorage.getItem('appearance-mode')
  var legacy = localStorage.getItem('darkMode')
  var mode = stored || '${getDefaultMode()}'
  var prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  var hour = new Date().getHours()

  var sr = parseInt(localStorage.getItem('appearance-sunrise'), 10)
  var ss = parseInt(localStorage.getItem('appearance-sunset'), 10)
  var hasCustom = !isNaN(sr) && !isNaN(ss)
  var dayStart = hasCustom ? sr : ${darkTimeRange ? darkTimeRange[1] : 'NaN'}
  var nightStart = hasCustom ? ss : ${darkTimeRange ? darkTimeRange[0] : 'NaN'}
  var hasRule =
    !isNaN(dayStart) && !isNaN(nightStart) && dayStart !== nightStart
  var isNight =
    hasRule &&
    (nightStart > dayStart
      ? hour >= nightStart || hour < dayStart
      : hour >= nightStart && hour < dayStart)

  var shouldBeDark
  if (stored === null && legacy !== null) {
    shouldBeDark = legacy === 'true' || legacy === 'dark'
  } else if (mode === 'dark') {
    shouldBeDark = true
  } else if (mode === 'light') {
    shouldBeDark = false
  } else if (mode === 'auto') {
    shouldBeDark = prefersDark
  } else {
    // time：无有效时段配置时退回系统偏好
    shouldBeDark = hasRule ? isNight : prefersDark
  }

  document.documentElement.classList.add(shouldBeDark ? 'dark' : 'light')
})()
`

class MyDocument extends Document {
  static async getInitialProps(ctx) {
    const initialProps = await Document.getInitialProps(ctx)
    return { ...initialProps }
  }

  render() {
    return (
      <Html lang={BLOG.LANG}>
        <Head>
          <link rel='preconnect' href='https://images.unsplash.com' />
          <link rel='dns-prefetch' href='//images.unsplash.com' />

          {/* 预加载字体 */}
          {BLOG.FONT_AWESOME && (
            <>
              {isLocalFontAwesome && (
                <>
                  <link
                    rel='preload'
                    href='/vendor/fontawesome/webfonts/fa-solid-900.woff2'
                    as='font'
                    type='font/woff2'
                    crossOrigin='anonymous'
                  />
                  <link
                    rel='preload'
                    href='/vendor/fontawesome/webfonts/fa-regular-400.woff2'
                    as='font'
                    type='font/woff2'
                    crossOrigin='anonymous'
                  />
                  <link
                    rel='preload'
                    href='/vendor/fontawesome/webfonts/fa-brands-400.woff2'
                    as='font'
                    type='font/woff2'
                    crossOrigin='anonymous'
                  />
                </>
              )}
              <style
                dangerouslySetInnerHTML={{
                  __html:
                    '.fa,.fas,.far,.fab,.fa-solid,.fa-regular,.fa-brands{display:inline-flex;width:1.25em;min-width:1.25em;height:1em;align-items:center;justify-content:center;text-align:center;line-height:1}'
                }}
              />
              <link
                id='font-awesome-css'
                rel='preload'
                as='style'
                href={BLOG.FONT_AWESOME}
              />
              <script
                dangerouslySetInnerHTML={{
                  __html:
                    "requestAnimationFrame(function(){var l=document.getElementById('font-awesome-css');if(l)l.rel='stylesheet'})"
                }}
              />
              <noscript>
                <link rel='stylesheet' href={BLOG.FONT_AWESOME} />
              </noscript>
            </>
          )}

          {/* 预先设置深色模式，避免闪烁 */}
          <script dangerouslySetInnerHTML={{ __html: darkModeScript }} />
        </Head>

        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    )
  }
}

export default MyDocument
