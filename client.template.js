window.__ModuleLoader__.load({
  id: 'dsh-stock-hud',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } = React

    const STOCK_SEARCH_DATA = __STOCK_SEARCH_DATA__;

    const NS = 'stock-hud'
    const STORAGE_KEY = 'dsh-stock-hud:v1'
    const MAX_STOCKS = 20
    const BALL_SIZE = 66
    const QUOTE_INTERVAL_MS = 5000
    const QUOTE_TIMEOUT_MS = 4500
    const DEFAULT_ROTATE_SECONDS = 8
    const ROTATION_OPTIONS = [1, 2, 3, 5, 8, 10, 15, 30, 60]
    const FALLBACK = { symbol: 'sh000001', code: '000001', name: 'SSE Composite' }

    // A-share trading calendar: the bubble shows on weekdays (Asia/Shanghai)
    // from 09:00 to 15:00, including the lunch break, minus exchange holidays.
    // Weekends are excluded by the weekday check, so the holiday table lists
    // weekday closures only.
    const TRADING_SESSIONS = [
      { start: 9 * 60, end: 15 * 60 },
    ]
    const MARKET_HOLIDAYS = new Set([
      // 2026 · 沪深北交易所 2026 年部分节假日休市安排（2025-12-22 发布）
      '2026-01-01', '2026-01-02',
      '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20', '2026-02-23',
      '2026-04-06',
      '2026-05-01', '2026-05-04', '2026-05-05',
      '2026-06-19',
      '2026-09-25',
      '2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07',
      // 2027 · 依国务院办公厅 2027 年部分节假日安排（2026-11-05 发布），待交易所年度公告确认
      '2027-01-01',
      '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12',
      '2027-04-05',
      '2027-05-03', '2027-05-04', '2027-05-05',
      '2027-06-09',
      '2027-09-15',
      '2027-10-01', '2027-10-04', '2027-10-05', '2027-10-06', '2027-10-07',
    ])
    const SHANGHAI_FORMATTER = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    })

    function shanghaiNow(now) {
      const parts = SHANGHAI_FORMATTER.formatToParts(now)
      const values = {}
      for (const part of parts) values[part.type] = part.value
      const year = Number(values.year)
      const month = Number(values.month)
      const day = Number(values.day)
      const hour = Number(values.hour)
      const minute = Number(values.minute)
      const second = Number(values.second)
      return {
        year,
        month,
        day,
        hour,
        minute,
        second,
        dateKey: values.year + '-' + values.month + '-' + values.day,
        utc: Date.UTC(year, month - 1, day, hour, minute, second),
        weekday: new Date(year, month - 1, day).getDay(),
      }
    }

    function isTradingTime(now) {
      const clock = shanghaiNow(now || new Date())
      if (clock.weekday === 0 || clock.weekday === 6) return false
      if (MARKET_HOLIDAYS.has(clock.dateKey)) return false
      const minuteOfDay = clock.hour * 60 + clock.minute
      return TRADING_SESSIONS.some(session => minuteOfDay >= session.start && minuteOfDay < session.end)
    }

    function msUntilNextTradingBoundary(now) {
      const clock = shanghaiNow(now || new Date())
      const base = Date.UTC(clock.year, clock.month - 1, clock.day)
      const candidates = [
        base + (9 * 60 * 60000),
        base + (15 * 60 * 60000),
        base + 86400000 + (9 * 60 * 60000),
      ]
      let next = Infinity
      for (const candidate of candidates) {
        const delay = candidate - clock.utc
        if (delay > 0 && delay < next) next = delay
      }
      return Math.max(1000, next)
    }

    const DICTIONARIES = {
      en: {
        'launcher': 'Stock ticker',
        'launcherOpen': 'Open stock ticker settings',
        'title': 'Watchlist',
        'close': 'Close',
        'searchPlaceholder': 'Search code, name, or pinyin',
        'searchLabel': 'Search stocks',
        'clearSearch': 'Clear search',
        'noResults': 'No matching stocks',
        'watchlist': 'Your watchlist',
        'empty': 'No watchlist stocks. The bubble shows the SSE Composite.',
        'add': 'Add {name}',
        'added': 'Added',
        'addedToast': '{name} added',
        'remove': 'Remove {name}',
        'full': 'The watchlist is full ({max}).',
        'toggle': 'Show floating bubble',
        'toggleHint': 'When off, turn it back on in Settings → General.',
        'closedHint': 'The bubble stays hidden outside trading hours and shows automatically from 09:00 to 15:00 on trading days.',
        'dataSource': 'Quotes: Tencent · {time}',
        'dataSourceNoTime': 'Quotes: Tencent',
        'quoteErrorShort': 'Quote update failed',
        'quoteStaleShort': 'Quotes delayed',
        'fallbackName': 'SSE Composite',
        'dragHint': 'drag to move',
        'openSettingsAria': 'Click, press Enter, or right-click to open watchlist settings.',
        'emptyHidden': 'Turn the bubble on to show the SSE Composite.',
        'resultCount': 'Matches: {count}',
        'removedToast': '{name} removed',
        'maxHint': 'Up to {max}',
        'count': '{count} / {max}',
        'rotationInterval': 'Rotation interval',
        'rotationIntervalHint': 'Used when multiple stocks rotate',
        'seconds': '{count}s',
        'settingsRowTitle': 'Floating stock bubble',
        'settingsRowDescription': 'Show the draggable price bubble above the app. When on, it appears only on trading days, 09:00–15:00 Beijing time (including the lunch break); turn it back on here.',
      },
      zh: {
        'launcher': '行情',
        'launcherOpen': '打开行情设置',
        'title': '自选股',
        'close': '关闭',
        'searchPlaceholder': '搜索代码、名称或拼音',
        'searchLabel': '搜索股票',
        'clearSearch': '清除搜索',
        'noResults': '没有匹配的股票',
        'watchlist': '我的自选股',
        'empty': '尚未添加自选股，悬浮球显示上证指数。',
        'add': '添加 {name}',
        'added': '已添加',
        'addedToast': '已添加 {name}',
        'remove': '删除 {name}',
        'full': '自选股已达上限（{max} 只）。',
        'toggle': '显示悬浮球',
        'toggleHint': '关闭后可在「设置 → 通用设置」中重新打开。',
        'closedHint': '当前非交易时段，悬浮球自动隐藏；交易日 9:00–15:00 自动显示。',
        'dataSource': '行情：腾讯 · {time}',
        'dataSourceNoTime': '行情：腾讯',
        'quoteErrorShort': '行情中断',
        'quoteStaleShort': '行情延迟',
        'fallbackName': '上证指数',
        'dragHint': '按住拖动',
        'openSettingsAria': '点击、回车或右键打开自选股设置。',
        'emptyHidden': '开启悬浮球后将显示上证指数。',
        'resultCount': '匹配：{count}',
        'removedToast': '已删除 {name}',
        'maxHint': '最多 {max} 只',
        'count': '{count} / {max}',
        'rotationInterval': '轮播间隔',
        'rotationIntervalHint': '多只股票时生效',
        'seconds': '{count} 秒',
        'settingsRowTitle': '行情悬浮球',
        'settingsRowDescription': '在界面上显示可拖动的行情球。开启后仅在交易日 9:00–15:00 显示（含午间休市），其余时间自动隐藏。',
      },
    }

    const STOCKS = STOCK_SEARCH_DATA.map(([symbol, code, name, pinyin, initials]) => ({
      symbol, code, name, pinyin, initials,
    }))
    const STOCK_BY_SYMBOL = new Map(STOCKS.map(stock => [stock.symbol, stock]))

    const CAPTION_MARKET = { sh: 'SH', sz: 'SZ', bj: 'BJ' }

    const APP_CSS = [
      '.dsh-stock-hud-ball{position:fixed;z-index:80;width:' + BALL_SIZE + 'px;height:' + BALL_SIZE + 'px;border-radius:50%!important;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1,#fff));border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.16));box-shadow:none;clip-path:circle(50% at 50% 50%);filter:drop-shadow(0 8px 18px rgba(0,0,0,.16));color:var(--dsw-alias-label-primary,#111);font-family:var(--dsh-font-family-text,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);user-select:none;-webkit-user-select:none;touch-action:none;cursor:grab;overflow:hidden;isolation:isolate;outline:none;transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}',
      '.dsh-stock-hud-ball:hover{transform:scale(1.018);filter:drop-shadow(0 12px 24px rgba(0,0,0,.2));border-color:var(--dsw-alias-border-l3,var(--dsw-alias-border-l2,rgba(0,0,0,.2)))}',
      '.dsh-stock-hud-ball:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--dsw-alias-brand-primary,#2b7fff)}',
      '.dsh-stock-hud-ball.is-dragging{cursor:grabbing;transform:scale(1.012);transition:none}',
      '.dsh-stock-hud-price[data-compact="true"]{font-size:max(12px,calc(var(--dsh-content-font-size,16px) * .8))}',
      '.dsh-stock-hud-content{display:flex;align-items:baseline;justify-content:center;gap:2px;max-width:calc(100% - 6px);min-width:0;animation:dsh-stock-hud-swap .28s ease-out both}',
      '.dsh-stock-hud-initial{flex:0 0 auto;color:var(--dsw-alias-label-secondary,#666);font-size:11px;line-height:1;font-weight:680;letter-spacing:0;text-transform:uppercase}',
      '.dsh-stock-hud-price{display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit;font-size:var(--dsh-content-font-size,16px);line-height:1;font-weight:620;letter-spacing:-.03em;font-variant-numeric:tabular-nums;text-align:center}',
      '.dsh-stock-hud-backdrop{position:fixed;inset:0;z-index:88;background:transparent}',
      '.dsh-stock-hud-backdrop.is-modal{background:rgba(4,8,12,.3);backdrop-filter:blur(1.5px)}',
      '.dsh-stock-hud-panel{position:fixed;z-index:89;display:flex;flex-direction:column;box-sizing:border-box;width:352px;max-width:calc(100vw - 24px);max-height:min(590px,calc(100vh - 24px));overflow:hidden;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.14));border-radius:16px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1,#fff));box-shadow:0 24px 70px rgba(0,0,0,.25),0 4px 16px rgba(0,0,0,.1);color:var(--dsw-alias-label-primary,#111);font-family:var(--dsh-font-family-text,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);animation:dsh-stock-hud-panel .16s ease-out}',
      '.dsh-stock-hud-panel.is-modal{left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100vw - 24px))}',
      '.dsh-stock-hud-panel-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 14px 8px 16px;flex:0 0 auto}',
      '.dsh-stock-hud-title{margin:0;font-size:15px;line-height:20px;font-weight:650;letter-spacing:-.01em;color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-icon-button{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex:0 0 auto;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,#666);cursor:pointer}',
      '.dsh-stock-hud-icon-button:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-icon-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:1px}',
      '.dsh-stock-hud-toggle-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:2px 12px 8px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1));border-radius:10px;background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1,#f5f5f5));cursor:pointer}',
      '.dsh-stock-hud-toggle-row:hover{border-color:var(--dsw-alias-border-l2,rgba(0,0,0,.2))}',
      '.dsh-stock-hud-toggle-copy{min-width:0}',
      '.dsh-stock-hud-toggle-label{color:var(--dsw-alias-label-primary,#111);font-size:12.5px;line-height:17px;font-weight:560}',
      '.dsh-stock-hud-toggle-hint{margin-top:2px;color:var(--dsw-alias-label-tertiary,#888);font-size:10px;line-height:14px}',
      '.dsh-stock-hud-switch{position:relative;width:36px;height:22px;flex:0 0 auto;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l2,rgba(0,0,0,.2));cursor:pointer;transition:background .16s ease}',
      '.dsh-stock-hud-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#2b7fff)}',
      '.dsh-stock-hud-switch::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-bg-base,#fff);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .16s ease}',
      '.dsh-stock-hud-switch[aria-checked="true"]::after{transform:translateX(14px)}',
      '.dsh-stock-hud-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:2px}',
      '.dsh-stock-hud-interval-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 12px 8px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1));border-radius:10px;background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1,#f5f5f5))}',
      '.dsh-stock-hud-interval-copy{min-width:0}',
      '.dsh-stock-hud-interval-label{color:var(--dsw-alias-label-primary,#111);font-size:12.5px;line-height:17px;font-weight:560}',
      '.dsh-stock-hud-interval-hint{margin-top:2px;color:var(--dsw-alias-label-tertiary,#888);font-size:10px;line-height:14px}',
      '.dsh-stock-hud-select{height:30px;flex:0 0 auto;padding:0 8px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.16));border-radius:7px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111);font-family:inherit;font-size:11.5px;line-height:28px;cursor:pointer;outline:none}',
      '.dsh-stock-hud-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:1px}',
      '.dsh-stock-hud-search{position:relative;margin:0 12px 6px;flex:0 0 auto}',
      '.dsh-stock-hud-search-icon{position:absolute;left:11px;top:50%;display:flex;color:var(--dsw-alias-label-tertiary,#888);transform:translateY(-50%);pointer-events:none}',
      '.dsh-stock-hud-input{box-sizing:border-box;width:100%;height:36px;padding:0 34px 0 33px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.16));border-radius:9px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111);font-family:inherit;font-size:12.5px;line-height:34px;outline:none;transition:border-color .15s ease}',
      '.dsh-stock-hud-input::placeholder{color:var(--dsw-alias-label-tertiary,#999)}',
      '.dsh-stock-hud-input:focus{border-color:var(--dsw-alias-brand-primary,#2b7fff)}',
      '.dsh-stock-hud-clear{position:absolute;right:4px;top:4px;display:flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer}',
      '.dsh-stock-hud-clear:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-notice{min-height:15px;margin:0 16px 3px;color:var(--dsw-alias-state-success-primary,#1a8f5a);font-size:10.5px;line-height:15px;flex:0 0 auto}',
      '.dsh-stock-hud-body{min-height:96px;padding:0 12px 8px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-scrollbar-bg-l2,rgba(0,0,0,.2)) transparent}',
      '.dsh-stock-hud-body::-webkit-scrollbar{width:8px}.dsh-stock-hud-body::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:8px;background-clip:padding-box;background-color:var(--dsw-alias-scrollbar-bg-l2,rgba(0,0,0,.2))}',
      '.dsh-stock-hud-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 4px 5px;color:var(--dsw-alias-label-tertiary,#888);font-size:10.5px;line-height:15px;font-weight:600;letter-spacing:.02em}',
      '.dsh-stock-hud-section-meta{font-weight:500;font-variant-numeric:tabular-nums}',
      '.dsh-stock-hud-rows{display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none}',
      '.dsh-stock-hud-row{display:flex;align-items:center;gap:9px;min-height:46px;padding:6px 7px;border-radius:9px}',
      '.dsh-stock-hud-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05))}',
      '.dsh-stock-hud-market{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:26px;height:19px;border-radius:5px;background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.06));color:var(--dsw-alias-label-secondary,#666);font-size:9px;line-height:1;font-weight:700;letter-spacing:.03em}',
      '.dsh-stock-hud-row-copy{flex:1 1 auto;min-width:0}',
      '.dsh-stock-hud-row-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary,#111);font-size:12.5px;line-height:17px;font-weight:540}',
      '.dsh-stock-hud-row-meta{color:var(--dsw-alias-label-tertiary,#888);font-size:10px;line-height:14px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dsh-stock-hud-quote{display:flex;flex:0 0 auto;flex-direction:column;align-items:flex-end;min-width:48px;font-variant-numeric:tabular-nums;line-height:15px}',
      '.dsh-stock-hud-quote-price{color:var(--dsw-alias-label-primary,#111);font-size:12px;font-weight:600}',
      '.dsh-stock-hud-quote-pct{color:var(--dsw-alias-label-secondary,#666);font-size:10px;font-weight:560}',
      '.dsh-stock-hud-quote-pct[data-trend="up"]{color:var(--dsw-alias-state-error-primary,#c33)}',
      '.dsh-stock-hud-quote-pct[data-trend="down"]{color:var(--dsw-alias-state-success-primary,#1a8f5a)}',
      '.dsh-stock-hud-row-action{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer}',
      '.dsh-stock-hud-row-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-row-action.dsh-stock-hud-add{color:var(--dsw-alias-brand-primary,#2b7fff)}',
      '.dsh-stock-hud-row-action.dsh-stock-hud-remove:hover{color:var(--dsw-alias-state-error-primary,#c33)}',
      '.dsh-stock-hud-row-action:disabled{opacity:.55;cursor:default}',
      '.dsh-stock-hud-row-action:disabled:hover{background:transparent;color:var(--dsw-alias-state-success-primary,#1a8f5a)}',
      '.dsh-stock-hud-row-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:1px}',
      '.dsh-stock-hud-empty{margin:4px 0 8px;padding:18px 14px;border:1px dashed var(--dsw-alias-border-l2,rgba(0,0,0,.16));border-radius:10px;color:var(--dsw-alias-label-secondary,#666);font-size:11.5px;line-height:17px;text-align:center}',
      '.dsh-stock-hud-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:0 0 auto;padding:9px 16px 10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));color:var(--dsw-alias-label-tertiary,#888);font-size:10px;line-height:14px}',
      '.dsh-stock-hud-footer-error{color:var(--dsw-alias-state-error-primary,#c33);text-align:right}',
      '.dsh-stock-hud-launcher{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#666);font-family:var(--dsh-font-family-text,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:12.5px;line-height:1;text-align:left;cursor:pointer}',
      '.dsh-stock-hud-launcher:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-launcher:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:1px}',
      '.dsh-stock-hud-launcher.is-rail{justify-content:center;width:40px;height:40px;padding:0}',
      '.dsh-stock-hud-launcher-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '@keyframes dsh-stock-hud-swap{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}',
      '@keyframes dsh-stock-hud-panel{from{opacity:0}to{opacity:1}}',
      '@media (prefers-reduced-motion:reduce){.dsh-stock-hud-price,.dsh-stock-hud-panel,.dsh-stock-hud-ball{animation:none!important;transition:none!important}}',
    ].join('')

    const LAUNCHER_CSS = [
      '.dsh-stock-hud-launcher{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#666);font-family:var(--dsh-font-family-text,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:12.5px;line-height:1;text-align:left;cursor:pointer}',
      '.dsh-stock-hud-launcher:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-launcher:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:1px}',
      '.dsh-stock-hud-launcher.is-rail{justify-content:center;width:40px;height:40px;padding:0}',
      '.dsh-stock-hud-launcher-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    ].join('')

    const SETTINGS_ROW_CSS = [
      '.dsh-stock-hud-setting-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.14))}',
      '.dsh-stock-hud-setting-copy{min-width:0}',
      '.dsh-stock-hud-setting-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary,#111)}',
      '.dsh-stock-hud-setting-desc{margin-top:4px;color:var(--dsw-alias-label-secondary,#666);font-size:12px;line-height:18px}',
      '.dsh-stock-hud-switch{position:relative;width:36px;height:22px;flex:0 0 auto;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l2,rgba(0,0,0,.2));cursor:pointer;transition:background .16s ease}',
      '.dsh-stock-hud-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#2b7fff)}',
      '.dsh-stock-hud-switch::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-bg-base,#fff);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .16s ease}',
      '.dsh-stock-hud-switch[aria-checked="true"]::after{transform:translateX(14px)}',
      '.dsh-stock-hud-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2b7fff);outline-offset:2px}',
    ].join('')

    function StyleTag({ css }) {
      return h('style', { 'data-dsh-stock-hud-style': '' }, css)
    }

    function normalizeQuery(value) {
      return String(value || '').trim().toLowerCase().replace(/\s+/g, '')
    }

    function searchStocks(query, limit) {
      const q = normalizeQuery(query)
      if (!q) return []
      const scored = []
      for (const stock of STOCKS) {
        let score = -1
        if (stock.code === q) score = 0
        else if (stock.code.startsWith(q)) score = 1
        else if (stock.name.toLowerCase() === q) score = 2
        else if (stock.name.toLowerCase().startsWith(q)) score = 3
        else if (stock.initials === q) score = 4
        else if (stock.initials.startsWith(q)) score = 5
        else if (stock.pinyin.startsWith(q)) score = 6
        else if (stock.name.toLowerCase().includes(q)) score = 7
        else if (stock.pinyin.includes(q)) score = 8
        else if (stock.initials.includes(q)) score = 9
        else if (stock.code.includes(q)) score = 10
        if (score >= 0) scored.push({ stock, score })
      }
      scored.sort((left, right) => left.score - right.score
        || left.stock.code.localeCompare(right.stock.code)
        || left.stock.name.localeCompare(right.stock.name))
      return scored.slice(0, limit).map(entry => entry.stock)
    }

    function clampPosition(value) {
      const width = typeof window === 'undefined' ? 1440 : window.innerWidth
      const height = typeof window === 'undefined' ? 900 : window.innerHeight
      const margin = 12
      const x = Number(value && value.x)
      const y = Number(value && value.y)
      return {
        x: Math.min(Math.max(margin, Number.isFinite(x) ? x : width - BALL_SIZE - 32), Math.max(margin, width - BALL_SIZE - margin)),
        y: Math.min(Math.max(margin, Number.isFinite(y) ? y : 116), Math.max(margin, height - BALL_SIZE - margin)),
      }
    }

    function defaultPosition() {
      const width = typeof window === 'undefined' ? 1440 : window.innerWidth
      return { x: Math.max(16, width - BALL_SIZE - 34), y: 116 }
    }

    function cleanStoredStock(value) {
      if (value === null || typeof value !== 'object') return null
      const symbol = String(value.symbol || '').toLowerCase()
      if (!/^(sh|sz|bj)\d{6}$/.test(symbol)) return null
      const known = STOCK_BY_SYMBOL.get(symbol)
      const code = String(value.code || (known && known.code) || symbol.slice(2)).slice(0, 6)
      const name = String(value.name || (known && known.name) || symbol).slice(0, 40)
      return { symbol, code, name }
    }

    function loadStoredState() {
      let saved = null
      try {
        saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null')
      } catch {
        saved = null
      }
      const watchlist = []
      const seen = new Set()
      if (saved && Array.isArray(saved.watchlist)) {
        for (const entry of saved.watchlist) {
          const stock = cleanStoredStock(entry)
          if (stock === null || seen.has(stock.symbol)) continue
          seen.add(stock.symbol)
          watchlist.push(stock)
          if (watchlist.length >= MAX_STOCKS) break
        }
      }
      const rawSeconds = saved === null ? NaN : Number(saved.rotateSeconds)
      const rotateSeconds = Number.isFinite(rawSeconds)
        ? Math.min(60, Math.max(1, Math.round(rawSeconds)))
        : DEFAULT_ROTATE_SECONDS
      return {
        watchlist,
        hidden: saved !== null && saved.hidden === true,
        rotateSeconds,
        pos: saved !== null && saved.pos ? clampPosition(saved.pos) : defaultPosition(),
      }
    }

    function createStore() {
      const initial = loadStoredState()
      let state = {
        watchlist: initial.watchlist,
        hidden: initial.hidden,
        rotateSeconds: initial.rotateSeconds,
        pos: initial.pos,
        settingsOpen: false,
        settingsAnchor: 'ball',
      }
      const listeners = new Set()

      const emit = () => {
        for (const listener of listeners) listener()
      }

      const persist = () => {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
            watchlist: state.watchlist.map(stock => ({ symbol: stock.symbol, code: stock.code, name: stock.name })),
            hidden: state.hidden,
            rotateSeconds: state.rotateSeconds,
            pos: state.pos,
          }))
        } catch {
          // Storage can be unavailable in private or restricted contexts; the live session still works.
        }
      }

      const update = (patch) => {
        state = { ...state, ...patch }
        emit()
      }

      return {
        getSnapshot() {
          return state
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        addStock(stock) {
          if (state.watchlist.length >= MAX_STOCKS) return 'full'
          if (state.watchlist.some(entry => entry.symbol === stock.symbol)) return 'exists'
          const clean = { symbol: stock.symbol, code: stock.code, name: stock.name }
          update({ watchlist: state.watchlist.concat(clean) })
          persist()
          return 'added'
        },
        removeStock(symbol) {
          if (!state.watchlist.some(entry => entry.symbol === symbol)) return
          update({ watchlist: state.watchlist.filter(entry => entry.symbol !== symbol) })
          persist()
        },
        setHidden(hidden) {
          update(hidden
            ? { hidden: true, settingsOpen: false }
            : { hidden: false })
          persist()
        },
        setRotateSeconds(value) {
          const seconds = Number(value)
          if (!Number.isFinite(seconds)) return
          update({ rotateSeconds: Math.min(60, Math.max(1, Math.round(seconds))) })
          persist()
        },
        openSettings(anchor) {
          update({ settingsOpen: true, settingsAnchor: anchor })
        },
        closeSettings() {
          update({ settingsOpen: false })
        },
        toggleSettings(anchor) {
          if (state.settingsOpen && state.settingsAnchor === anchor) {
            update({ settingsOpen: false })
          } else {
            update({ settingsOpen: true, settingsAnchor: anchor })
          }
        },
        savePosition(pos) {
          update({ pos: clampPosition(pos) })
          persist()
        },
      }
    }

    const store = createStore()

    function useStoreSnapshot(target) {
      const [snapshot, setSnapshot] = useState(() => target.getSnapshot())
      useEffect(() => {
        const unsubscribe = target.subscribe(() => setSnapshot(target.getSnapshot()))
        setSnapshot(target.getSnapshot())
        return unsubscribe
      }, [target])
      return snapshot
    }

    function toNumber(value) {
      if (value === null || value === undefined || value === '') return null
      const number = Number(value)
      return Number.isFinite(number) ? number : null
    }

    function parseQuotes(text) {
      const quotes = {}
      const pattern = /v_((?:sh|sz|bj)\d{6})="([^"]*)"/g
      let match
      while ((match = pattern.exec(text)) !== null) {
        const fields = match[2].split('~')
        if (fields.length < 33) continue
        const price = toNumber(fields[3])
        const pct = toNumber(fields[32])
        const change = toNumber(fields[31])
        quotes[match[1]] = {
          symbol: match[1],
          code: fields[2] || match[1].slice(2),
          name: fields[1] || '',
          price: price !== null && price > 0 ? price : null,
          pct,
          change,
          time: fields[30] || null,
        }
      }
      return quotes
    }

    function useQuotes(symbols, active) {
      const [state, setState] = useState({ quotes: {}, status: 'idle', updatedAt: null })
      const key = symbols.join(',')

      useEffect(() => {
        if (!active || symbols.length === 0) return undefined
        let disposed = false
        let controller = null
        let timer = null
        let requestSerial = 0

        setState(previous => symbols.some(symbol => previous.quotes[symbol] === undefined)
          ? { ...previous, status: 'loading' }
          : previous)

        const load = async () => {
          if (document.visibilityState === 'hidden') return
          const serial = ++requestSerial
          if (controller !== null) controller.abort()
          controller = new AbortController()
          const request = controller
          let timedOut = false
          const timeout = window.setTimeout(() => {
            timedOut = true
            request.abort()
          }, QUOTE_TIMEOUT_MS)
          try {
            const response = await fetch('https://qt.gtimg.cn/q=' + symbols.join(','), {
              signal: request.signal,
              cache: 'no-store',
            })
            if (!response.ok) throw new Error('HTTP ' + response.status)
            const buffer = await response.arrayBuffer()
            const text = new TextDecoder('gbk').decode(buffer)
            const parsed = parseQuotes(text)
            if (Object.keys(parsed).length === 0) throw new Error('empty quote response')
            if (disposed || serial !== requestSerial) return
            setState(previous => ({
              quotes: { ...previous.quotes, ...parsed },
              status: 'ready',
              updatedAt: Date.now(),
            }))
          } catch (error) {
            if (disposed || serial !== requestSerial) return
            if (error && error.name === 'AbortError' && !timedOut) return
            setState(previous => ({
              ...previous,
              status: Object.keys(previous.quotes).length > 0 ? 'stale' : 'error',
            }))
          } finally {
            window.clearTimeout(timeout)
          }
        }

        void load()
        timer = window.setInterval(() => { void load() }, QUOTE_INTERVAL_MS)
        const onVisibility = () => {
          if (document.visibilityState === 'visible') void load()
        }
        document.addEventListener('visibilitychange', onVisibility)

        return () => {
          disposed = true
          if (controller !== null) controller.abort()
          if (timer !== null) window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [key, active])

      return state
    }

    function formatPrice(value) {
      return value === null || value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(2)
    }

    function formatPercent(value) {
      if (value === null || value === undefined || !Number.isFinite(value)) return '—'
      const prefix = value > 0 ? '+' : ''
      return prefix + value.toFixed(2) + '%'
    }

    function trendOf(quote) {
      if (!quote || quote.pct === null || quote.pct === undefined) return 'flat'
      if (quote.pct > 0) return 'up'
      if (quote.pct < 0) return 'down'
      return 'flat'
    }

    function marketOf(symbol) {
      return CAPTION_MARKET[symbol.slice(0, 2)] || symbol.slice(0, 2).toUpperCase()
    }

    function initialOf(stock) {
      if (stock.symbol === FALLBACK.symbol) return 'S'
      const known = STOCK_BY_SYMBOL.get(stock.symbol)
      if (known && known.initials) return known.initials.charAt(0).toUpperCase()
      const ascii = String(stock.name || '').match(/[A-Za-z]/)
      return ascii ? ascii[0].toUpperCase() : '·'
    }

    function formatTime(timestamp) {
      if (!timestamp) return ''
      try {
        return new Date(timestamp).toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      } catch {
        return ''
      }
    }

    function IconSearch({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('circle', { cx: 7, cy: 7, r: 4.5, stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', { d: 'M10.4 10.4L13.5 13.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }))
    }

    function IconClose({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function IconPlus({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M8 3.2v9.6M3.2 8h9.6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function IconCheck({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M3.2 8.4l3.1 3 6.4-6.7', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function IconTrash({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M3.8 4.6h8.4M6.1 4.6V3.3h3.8v1.3M5 4.6l.5 8h5l.5-8M6.7 7v3.4M9.3 7v3.4', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function IconStock({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 8.2, stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', { d: 'M7.4 14.5l2.5-2.8 2 1.8 3.7-4.4 2 1.8', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function StockHudApp({ t }) {
      const snapshot = useStoreSnapshot(store)
      const [position, setPosition] = useState(() => clampPosition(snapshot.pos || defaultPosition()))
      const [dragging, setDragging] = useState(false)
      const [index, setIndex] = useState(0)
      const positionRef = useRef(position)
      positionRef.current = position

      const usingFallback = snapshot.watchlist.length === 0
      const list = usingFallback ? [FALLBACK] : snapshot.watchlist
      const listKey = list.map(stock => stock.symbol).join(',')
      const [tradingNow, setTradingNow] = useState(() => isTradingTime())
      const ballVisible = !snapshot.hidden && tradingNow
      const active = ballVisible || snapshot.settingsOpen
      const quoteState = useQuotes(list.map(stock => stock.symbol), active)

      useEffect(() => {
        let timer = null
        const refresh = () => {
          window.clearTimeout(timer)
          const now = new Date()
          setTradingNow(isTradingTime(now))
          timer = window.setTimeout(refresh, msUntilNextTradingBoundary(now))
        }
        refresh()
        document.addEventListener('visibilitychange', refresh)
        window.addEventListener('focus', refresh)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('visibilitychange', refresh)
          window.removeEventListener('focus', refresh)
        }
      }, [])

      useEffect(() => {
        const onResize = () => setPosition(current => clampPosition(current))
        window.addEventListener('resize', onResize)
        return () => { window.removeEventListener('resize', onResize) }
      }, [])

      useEffect(() => {
        setIndex(0)
      }, [listKey])

      useEffect(() => {
        if (!ballVisible || list.length < 2) return undefined
        const timer = window.setInterval(() => {
          setIndex(current => (current + 1) % list.length)
        }, Math.max(1, Number(snapshot.rotateSeconds) || DEFAULT_ROTATE_SECONDS) * 1000)
        return () => { window.clearInterval(timer) }
      }, [listKey, list.length, ballVisible, snapshot.rotateSeconds])

      const safeIndex = list.length === 0 ? 0 : index % list.length
      const current = list[safeIndex] || FALLBACK
      const currentQuote = quoteState.quotes[current.symbol]
      const displayName = usingFallback
        ? t('fallbackName')
        : (currentQuote && currentQuote.name ? currentQuote.name : current.name)


      const closeSettings = useCallback(() => { store.closeSettings() }, [])

      useEffect(() => {
        if (!snapshot.settingsOpen) return undefined
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            store.closeSettings()
          }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => { window.removeEventListener('keydown', onKeyDown) }
      }, [snapshot.settingsOpen])

      const beginDrag = (event) => {
        if (event.button !== 0) return
        if (event.target && event.target.closest && event.target.closest('button,a,input')) return
        event.preventDefault()
        try { event.currentTarget.focus({ preventScroll: true }) } catch {}
        const startX = event.clientX
        const startY = event.clientY
        const start = { x: positionRef.current.x, y: positionRef.current.y }
        let moved = false
        let last = start
        try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}

        const onMove = (moveEvent) => {
          const deltaX = moveEvent.clientX - startX
          const deltaY = moveEvent.clientY - startY
          if (!moved && Math.abs(deltaX) + Math.abs(deltaY) > 4) moved = true
          const next = clampPosition({ x: start.x + deltaX, y: start.y + deltaY })
          last = next
          setPosition(next)
          if (moved) setDragging(true)
        }

        const finish = () => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', finish)
          window.removeEventListener('pointercancel', finish)
          setDragging(false)
          if (moved) store.savePosition(last)
          else store.openSettings('ball')
        }

        window.addEventListener('pointermove', onMove, { passive: false })
        window.addEventListener('pointerup', finish)
        window.addEventListener('pointercancel', finish)
      }

      const openSettings = (event) => {
        if (event) {
          event.preventDefault()
          event.stopPropagation()
        }
        store.openSettings('ball')
      }

      const onKeyDown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          store.openSettings('ball')
        }
      }

      const settingsOpen = snapshot.settingsOpen
      const style = h(StyleTag, { css: APP_CSS })
      const settings = settingsOpen
        ? h(SettingsLayer, {
          t,
          snapshot,
          quotes: quoteState.quotes,
          quoteStatus: quoteState.status,
          updatedAt: quoteState.updatedAt,
          ballPosition: position,
          ballVisible,
          onClose: closeSettings,
        })
        : null

      if (!ballVisible) {
        return h(React.Fragment, null, style, settings)
      }

      const priceText = formatPrice(currentQuote ? currentQuote.price : null)
      const ballLabel = displayName + ' ' + priceText
        + ' ' + formatPercent(currentQuote ? currentQuote.pct : null)
        + '. ' + t('dragHint') + '. ' + t('openSettingsAria')

      return h(React.Fragment, null,
        style,
        h('div', {
          className: 'dsh-stock-hud-ball' + (dragging ? ' is-dragging' : ''),
          style: { left: position.x + 'px', top: position.y + 'px' },
          role: 'button',
          tabIndex: 0,
          'aria-label': ballLabel,
          'aria-haspopup': 'dialog',
          'aria-expanded': settingsOpen ? 'true' : 'false',
          onPointerDown: beginDrag,
          onContextMenu: openSettings,
          onKeyDown,
        },
        h('div', { className: 'dsh-stock-hud-content', key: current.symbol },
          h('span', { className: 'dsh-stock-hud-initial', 'aria-hidden': 'true' }, initialOf(current)),
          h('span', {
            className: 'dsh-stock-hud-price',
            'data-compact': priceText.length > 5 ? 'true' : undefined,
          }, priceText))),
        settings)
    }

    function SettingsLayer({ t, snapshot, quotes, quoteStatus, updatedAt, ballPosition, ballVisible, onClose }) {
      const panelRef = useRef(null)
      const inputRef = useRef(null)
      const noticeTimer = useRef(null)
      const [query, setQuery] = useState('')
      const [notice, setNotice] = useState('')
      const [placement, setPlacement] = useState(null)
      const modal = !ballVisible || snapshot.settingsAnchor !== 'ball' || (typeof window !== 'undefined' && window.innerWidth < 640)
      const results = useMemo(() => searchStocks(query, 8), [query])
      const watchlist = snapshot.watchlist
      const full = watchlist.length >= MAX_STOCKS
      const added = (symbol) => watchlist.some(stock => stock.symbol === symbol)
      const rotationOptions = ROTATION_OPTIONS.includes(snapshot.rotateSeconds)
        ? ROTATION_OPTIONS
        : ROTATION_OPTIONS.concat(snapshot.rotateSeconds).sort((left, right) => left - right)

      useLayoutEffect(() => {
        if (modal) {
          setPlacement(null)
          return undefined
        }
        const place = () => {
          const node = panelRef.current
          if (!node) return
          const width = Math.min(352, window.innerWidth - 24)
          const height = node.offsetHeight || 520
          let left = ballPosition.x + BALL_SIZE + 14
          if (left + width > window.innerWidth - 12) left = ballPosition.x - width - 14
          left = Math.min(Math.max(12, left), Math.max(12, window.innerWidth - width - 12))
          let top = ballPosition.y + BALL_SIZE / 2 - Math.min(height, 300) / 2
          top = Math.min(Math.max(12, top), Math.max(12, window.innerHeight - height - 12))
          setPlacement(previous => previous !== null
            && Math.round(previous.left) === Math.round(left)
            && Math.round(previous.top) === Math.round(top)
            && Math.round(previous.width) === Math.round(width)
            ? previous : { left, top, width })
        }
        place()
        window.addEventListener('resize', place)
        return () => {
          window.removeEventListener('resize', place)
        }
      }, [modal, ballPosition.x, ballPosition.y])

      useEffect(() => {
        const previous = document.activeElement
        if (inputRef.current) inputRef.current.focus({ preventScroll: true })
        return () => {
          if (previous instanceof HTMLElement && previous.isConnected) {
            previous.focus({ preventScroll: true })
            return
          }
          const launcher = document.querySelector('.dsh-stock-hud-launcher')
          if (launcher instanceof HTMLElement) launcher.focus({ preventScroll: true })
        }
      }, [])

      useEffect(() => () => {
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
      }, [])

      const showNotice = (text) => {
        setNotice(text)
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
        noticeTimer.current = window.setTimeout(() => setNotice(''), 1800)
      }

      const add = (stock) => {
        const result = store.addStock(stock)
        if (result === 'full') {
          showNotice(t('full', { max: MAX_STOCKS }))
          return
        }
        if (result === 'added') showNotice(t('addedToast', { name: stock.name }))
        if (inputRef.current) inputRef.current.focus({ preventScroll: true })
      }

      const remove = (stock) => {
        store.removeStock(stock.symbol)
        showNotice(t('removedToast', { name: stock.name }))
        if (inputRef.current) inputRef.current.focus({ preventScroll: true })
      }

      const toggleHidden = () => {
        if (snapshot.hidden) store.setHidden(false)
        else store.setHidden(true)
      }

      const onPanelKeyDown = (event) => {
        if (event.key !== 'Tab') return
        const node = panelRef.current
        if (!node) return
        const focusable = Array.from(node.querySelectorAll(
          'button:not([disabled]),input:not([disabled]),[tabindex="0"]',
        )).filter(element => element.offsetParent !== null || element === document.activeElement)
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }

      const panelClass = 'dsh-stock-hud-panel' + (modal ? ' is-modal' : '')
      const panelStyle = modal ? undefined : (placement === null
        ? { left: ballPosition.x + 'px', top: ballPosition.y + 'px', visibility: 'hidden' }
        : { left: placement.left + 'px', top: placement.top + 'px', width: placement.width + 'px' })
      const timeLabel = updatedAt ? formatTime(updatedAt) : ''
      const countLabel = t('count', { count: watchlist.length, max: MAX_STOCKS })

      return h(React.Fragment, null,
        h('div', {
          className: 'dsh-stock-hud-backdrop' + (modal ? ' is-modal' : ''),
          onClick: onClose,
          'aria-hidden': 'true',
        }),
        h('section', {
          ref: panelRef,
          className: panelClass,
          style: panelStyle,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsh-stock-hud-settings-title',
          onKeyDown: onPanelKeyDown,
        },
        h('header', { className: 'dsh-stock-hud-panel-header' },
          h('h2', { className: 'dsh-stock-hud-title', id: 'dsh-stock-hud-settings-title' }, t('title')),
          h('button', {
            type: 'button',
            className: 'dsh-stock-hud-icon-button',
            'aria-label': t('close'),
            onClick: onClose,
          }, h(IconClose))),
        h('div', { className: 'dsh-stock-hud-toggle-row', onClick: toggleHidden },
          h('div', { className: 'dsh-stock-hud-toggle-copy' },
            h('div', { className: 'dsh-stock-hud-toggle-label' }, t('toggle')),
            h('div', { className: 'dsh-stock-hud-toggle-hint', id: 'dsh-stock-hud-toggle-hint' }, !snapshot.hidden && !ballVisible ? t('closedHint') : t('toggleHint'))),
          h('button', {
            type: 'button',
            role: 'switch',
            className: 'dsh-stock-hud-switch',
            'aria-checked': snapshot.hidden ? 'false' : 'true',
            'aria-label': t('toggle'),
            'aria-describedby': 'dsh-stock-hud-toggle-hint',
            onClick: (event) => {
              event.stopPropagation()
              toggleHidden()
            },
          })),
        h('div', { className: 'dsh-stock-hud-interval-row' },
          h('div', { className: 'dsh-stock-hud-interval-copy' },
            h('div', { className: 'dsh-stock-hud-interval-label' }, t('rotationInterval')),
            h('div', { className: 'dsh-stock-hud-interval-hint' }, t('rotationIntervalHint'))),
          h('select', {
            className: 'dsh-stock-hud-select',
            value: String(snapshot.rotateSeconds),
            'aria-label': t('rotationInterval'),
            onChange: event => store.setRotateSeconds(Number(event.target.value)),
          }, rotationOptions.map(seconds => h('option', {
            key: seconds,
            value: String(seconds),
          }, t('seconds', { count: seconds }))))),
        h('div', { className: 'dsh-stock-hud-search' },
          h('span', { className: 'dsh-stock-hud-search-icon' }, h(IconSearch)),
          h('input', {
            ref: inputRef,
            className: 'dsh-stock-hud-input',
            type: 'text',
            value: query,
            placeholder: t('searchPlaceholder'),
            'aria-label': t('searchLabel'),
            spellCheck: 'false',
            autoComplete: 'off',
            onChange: event => setQuery(event.target.value),
          }),
          query
            ? h('button', {
              type: 'button',
              className: 'dsh-stock-hud-clear',
              'aria-label': t('clearSearch'),
              onClick: () => setQuery(''),
            }, h(IconClose, { size: 12 }))
            : null),
        h('div', { className: 'dsh-stock-hud-notice', role: 'status', 'aria-live': 'polite' }, notice),
        h('div', { className: 'dsh-stock-hud-body' },
          query.trim()
            ? h(React.Fragment, null,
              h('div', { className: 'dsh-stock-hud-section-head' },
                h('span', null, t('searchLabel')),
                h('span', { className: 'dsh-stock-hud-section-meta' }, t('resultCount', { count: results.length }))),
              results.length === 0
                ? h('div', { className: 'dsh-stock-hud-empty' }, t('noResults'))
                : h('ul', { className: 'dsh-stock-hud-rows' },
                  results.map(stock => {
                    const inList = added(stock.symbol)
                    return h('li', { className: 'dsh-stock-hud-row', key: stock.symbol },
                      h('span', { className: 'dsh-stock-hud-market' }, marketOf(stock.symbol)),
                      h('div', { className: 'dsh-stock-hud-row-copy' },
                        h('div', { className: 'dsh-stock-hud-row-name' }, stock.name),
                        h('div', { className: 'dsh-stock-hud-row-meta' }, stock.code)),
                      h('button', {
                        type: 'button',
                        className: 'dsh-stock-hud-row-action dsh-stock-hud-add',
                        'aria-label': inList ? t('added') : t('add', { name: stock.name }),
                        title: full && !inList ? t('full', { max: MAX_STOCKS }) : undefined,
                        disabled: inList || full,
                        onClick: () => add(stock),
                      }, inList ? h(IconCheck) : h(IconPlus)))
                  })),
              h('div', { className: 'dsh-stock-hud-section-head' },
                h('span', null, t('watchlist')),
                h('span', { className: 'dsh-stock-hud-section-meta' }, countLabel)))
            : h('div', { className: 'dsh-stock-hud-section-head' },
              h('span', null, t('watchlist')),
              h('span', { className: 'dsh-stock-hud-section-meta' }, countLabel)),
          watchlist.length === 0
            ? h('div', { className: 'dsh-stock-hud-empty' }, t(snapshot.hidden ? 'emptyHidden' : 'empty'))
            : h('ul', { className: 'dsh-stock-hud-rows' },
              watchlist.map(stock => {
                const quote = quotes[stock.symbol]
                return h('li', { className: 'dsh-stock-hud-row', key: stock.symbol },
                  h('span', { className: 'dsh-stock-hud-market' }, marketOf(stock.symbol)),
                  h('div', { className: 'dsh-stock-hud-row-copy' },
                    h('div', { className: 'dsh-stock-hud-row-name' }, quote && quote.name ? quote.name : stock.name),
                    h('div', { className: 'dsh-stock-hud-row-meta' }, stock.code)),
                  h(QuoteMini, { quote }),
                  h('button', {
                    type: 'button',
                    className: 'dsh-stock-hud-row-action dsh-stock-hud-remove',
                    'aria-label': t('remove', { name: stock.name }),
                    onClick: () => remove(stock),
                  }, h(IconTrash)))
              }))),
        h('footer', { className: 'dsh-stock-hud-footer' },
          h('span', null, timeLabel
            ? t('dataSource', { time: timeLabel })
            : t('dataSourceNoTime')),
          quoteStatus === 'error' || quoteStatus === 'stale'
            ? h('span', { className: 'dsh-stock-hud-footer-error', role: 'status', 'aria-live': 'polite' },
              quoteStatus === 'stale' ? t('quoteStaleShort') : t('quoteErrorShort'))
            : h('span', null, t('maxHint', { max: MAX_STOCKS })))))
    }

    function QuoteMini({ quote }) {
      const trend = trendOf(quote)
      if (!quote) {
        return h('div', { className: 'dsh-stock-hud-quote' },
          h('span', { className: 'dsh-stock-hud-quote-price' }, '—'))
      }
      return h('div', { className: 'dsh-stock-hud-quote' },
        h('span', { className: 'dsh-stock-hud-quote-price' }, formatPrice(quote.price)),
        h('span', {
          className: 'dsh-stock-hud-quote-pct',
          'data-trend': trend,
        }, formatPercent(quote.pct)))
    }

    function SidebarAction({ wide, t }) {
      const snapshot = useStoreSnapshot(store)
      const label = t('launcherOpen')
      return h(React.Fragment, null,
        h(StyleTag, { css: LAUNCHER_CSS }),
        h('button', {
          type: 'button',
          className: 'dsh-stock-hud-launcher' + (wide ? '' : ' is-rail'),
          'aria-label': label,
          'aria-expanded': snapshot.settingsOpen,
          title: wide ? undefined : label,
          onClick: () => store.toggleSettings('sidebar'),
        },
        h(IconStock, { size: wide ? 16 : 18 }),
        wide ? h('span', { className: 'dsh-stock-hud-launcher-label' }, t('launcher')) : null))
    }

    function SettingsVisibilityRow({ t }) {
      const snapshot = useStoreSnapshot(store)
      const visible = !snapshot.hidden
      return h(React.Fragment, null,
        h(StyleTag, { css: SETTINGS_ROW_CSS }),
        h('div', { className: 'dsh-stock-hud-setting-row' },
          h('div', { className: 'dsh-stock-hud-setting-copy' },
            h('div', { className: 'dsh-stock-hud-setting-title', id: 'dsh-stock-hud-setting-title' }, t('settingsRowTitle')),
            h('div', { className: 'dsh-stock-hud-setting-desc', id: 'dsh-stock-hud-setting-desc' }, t('settingsRowDescription'))),
          h('button', {
            type: 'button',
            role: 'switch',
            className: 'dsh-stock-hud-switch',
            'aria-checked': visible ? 'true' : 'false',
            'aria-labelledby': 'dsh-stock-hud-setting-title',
            'aria-describedby': 'dsh-stock-hud-setting-desc',
            onClick: () => store.setHidden(visible),
          })))
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, {
        en: DICTIONARIES.en,
        zh: DICTIONARIES.zh,
      }), 'stock-hud: locale')

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'stock-hud',
        locale: NS,
      }, StockHudApp))

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: 'stock-hud-launcher',
        locale: NS,
      }, SidebarAction))

      ctx.slots.inject('settings.general.item', () => ctx.slots.register({
        name: 'settings.general.item',
        id: 'stock-hud-visibility',
        order: 50,
        locale: NS,
      }, SettingsVisibilityRow))
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    }
  },
})
