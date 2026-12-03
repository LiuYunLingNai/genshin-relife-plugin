import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import YAML from 'yaml'
import plugin from '../../../lib/plugins/plugin.js'
import puppeteer from '../../../lib/puppeteer/puppeteer.js'
import { getConfig, setConfig, resolveActiveTheme, pluginResources, pluginName } from '../model/config.js'
import {
  getCharacterPool,
  getCharacterData,
  detectDataSources,
  getMissingProviderHint
} from '../model/characterProvider.js'

const cdMap = new Map()

const identityPath = path.join(pluginResources, 'yaml', 'identity.yaml')
const colorPath = path.join(pluginResources, 'yaml', 'color.yaml')
const LAYOUT_FILES = {
  vertical: {
    tplFile: path.join(pluginResources, 'html', 'relife', 'relife.html'),
    cssUrl: pathToFileURL(path.join(pluginResources, 'html', 'relife', 'relife.css')).href
  },
  horizontal: {
    tplFile: path.join(pluginResources, 'html', 'relife', 'relife-horizontal.html'),
    cssUrl: pathToFileURL(path.join(pluginResources, 'html', 'relife', 'relife-horizontal.css')).href
  }
}

const GAME_META = {
  gs: {
    cnName: '原神',
    enName: 'GENSHIN IMPACT',
    worldMark: 'TEYVAT',
    descLabel: '人物身份',
    footerPrefix: 'Yunzai-Bot · Genshin Relife'
  },
  sr: {
    cnName: '星铁',
    enName: 'HONKAI: STAR RAIL',
    worldMark: 'STAR RAIL',
    descLabel: '角色档案',
    footerPrefix: 'Yunzai-Bot · Star Rail Relife'
  },
  zzz: {
    cnName: '绝区零',
    enName: 'ZENLESS ZONE ZERO',
    worldMark: 'ERIDU',
    descLabel: '代理人档案',
    footerPrefix: 'Yunzai-Bot · ZZZ Relife'
  }
}

const DEFAULT_THEME = {
  c1: '#0A8CC4',
  c2: 'rgba(56, 189, 248, 0.36)',
  c3: '#2AD4C8',
  ink: '#0F2A3D',
  tagBg: 'rgba(10, 140, 196, 0.14)',
  ribbon: 'rgba(120, 236, 245, 0.36)',
  mesh: 'linear-gradient(125deg, rgba(224, 248, 255, 0.92) 0%, rgba(228, 252, 248, 0.82) 40%, rgba(196, 238, 255, 0.52) 72%, rgba(168, 224, 250, 0.32) 100%)',
  watermark: 'RELIFE',
  accent: '#7AE4FF',
  soft: '#D6F7FF',
  glow: 'rgba(110, 224, 255, 0.32)',
  tint: 'rgba(14, 24, 38, 0.86)'
}

function loadYaml (filePath) {
  return YAML.parse(fs.readFileSync(filePath, 'utf-8')) || {}
}

function truncateText (text, maxLen = 62) {
  const str = String(text || '').trim()
  if (str.length <= maxLen) return str
  return str.slice(0, maxLen - 1).trimEnd() + '…'
}

async function resolveUserAvatar (e, fallbackUrl) {
  try {
    const memberAvatar = await e.member?.getAvatarUrl?.()
    if (memberAvatar) return memberAvatar
  } catch {}
  try {
    const friendAvatar = await e.friend?.getAvatarUrl?.()
    if (friendAvatar) return friendAvatar
  } catch {}
  if (e.sender?.avatar) return e.sender.avatar
  if (/^\d+$/.test(String(e.user_id || ''))) {
    return `https://q2.qlogo.cn/headimg_dl?dst_uin=${e.user_id}&spec=5`
  }
  return fallbackUrl || ''
}

function resolvePalette (colorData, charData) {
  const raw = colorData[charData.displayElem] || colorData[charData.elemName]
  if (typeof raw === 'string') {
    return { ...DEFAULT_THEME, c1: raw, accent: raw }
  }
  return { ...DEFAULT_THEME, ...(raw || {}) }
}

function buildRenderPayload ({ game, themeMode, layoutMode, charData, chosenName, identities, colorData, nickname, userKey, userIcon }) {
  const meta = GAME_META[game]
  const palette = resolvePalette(colorData, charData)
  const layoutKey = layoutMode === 'horizontal' ? 'horizontal' : 'vertical'
  const { tplFile, cssUrl } = LAYOUT_FILES[layoutKey]

  let subtitle = ''
  let tags = []
  let descText = ''
  let rankType = 'stars'
  const stars = '★'.repeat(Math.min(5, Math.max(4, charData.star || 5)))
  let agentRank = ''

  if (game === 'gs') {
    subtitle = charData.title || '提瓦特旅人'
    tags = [
      { k: '神之眼', v: charData.elemName || '未知', primary: true },
      ...(charData.weaponTypeName ? [{ k: '武器', v: charData.weaponTypeName }] : []),
      ...(charData.allegiance ? [{ k: '所属', v: charData.allegiance }] : [])
    ]
    descText = truncateText(identities[chosenName] || charData.desc || '提瓦特大陆的神秘旅人', 60)
  } else if (game === 'sr') {
    subtitle = charData.allegiance ? `所属 · ${charData.allegiance}` : (charData.weaponTypeName ? `${charData.weaponTypeName}命途行者` : '银河旅人')
    tags = [
      { k: '属性', v: charData.elemName || '未知', primary: true },
      ...(charData.weaponTypeName ? [{ k: '命途', v: charData.weaponTypeName }] : []),
      ...(charData.allegiance ? [{ k: '阵营', v: charData.allegiance }] : [])
    ]
    descText = truncateText(charData.desc || '搭乘星穹列车驶向群星的旅人', 62)
  } else {
    rankType = 'agent'
    agentRank = (charData.star || 5) >= 5 ? 'S' : 'A'
    subtitle = charData.enName || charData.allegiance || 'NEW ERIDU'
    tags = [
      { k: '属性', v: charData.displayElem || charData.elemName || '未知', primary: true },
      ...(charData.weaponTypeName ? [{ k: '特性', v: charData.weaponTypeName }] : []),
      ...(charData.allegiance ? [{ k: '阵营', v: charData.allegiance }] : [])
    ]
    descText = truncateText(charData.desc || '活跃在新艾利都空洞一线的代理人', 62)
  }

  const safeSaveId = (userKey || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_')
  const descSizeClass = descText.length > 34 ? 'identity-text-xl' : (descText.length > 16 ? 'identity-text-long' : '')

  return {
    tplFile,
    saveId: `relife_${game}_${layoutKey}_${safeSaveId}`,
    imgType: 'png',
    cssUrl,
    game,
    themeMode: themeMode === 'dark' ? 'dark' : 'vibrant',
    eyebrowEn: meta.enName,
    watermark: `${palette.watermark || 'RELIFE'} · ${meta.worldMark}`,
    descLabel: meta.descLabel,
    footer: `${meta.footerPrefix} · Powered by ${charData.provider || 'Mys-plugin'}`,
    name: charData.name,
    isLongName: charData.name.length >= 5,
    isExtraLongName: charData.name.length >= 7,
    subtitle,
    rankType,
    stars,
    agentRank,
    tags,
    descText,
    descSizeClass,
    theme: palette,
    nickname,
    userId: userKey,
    userIcon,
    cardUrl: charData.cardUrl,
    splashUrl: charData.splashUrl
  }
}

export class GenshinRelife extends plugin {
  constructor () {
    super({
      name: '米游三游转生',
      dsc: '随机转生成原神、星穹铁道或绝区零角色（适配 Mys-plugin / miao-plugin / ZZZ-Plugin）',
      event: 'message',
      priority: 1000,
      rule: [
        {
          reg: '^#*(原神)?转生$',
          fnc: 'relifeGs'
        },
        {
          reg: '^#*(?:\\*|星铁|崩铁|星轨|穹轨|星穹|星穹铁道|崩坏星穹铁道|铁道)转生$',
          fnc: 'relifeSr'
        },
        {
          reg: '^#*(?:%|％|绝区零|绝区|zzz|ZZZ)转生$',
          fnc: 'relifeZzz'
        },
        {
          reg: '^#*(原神|星铁|绝区零)?转生(设置)?(冷却|间隔|cd|CD)\\s*(\\d+)$',
          fnc: 'setCD'
        },
        {
          reg: '^#*(原神|星铁|绝区零)?转生(设置)?主题\\s*(自动|定时|auto|亮色|幻彩|浅色|vibrant|暗色|深色|dark)$',
          fnc: 'setTheme'
        },
        {
          reg: '^#*(原神|星铁|绝区零)?转生(设置)?夜间(时段|时间)\\s*(\\d{1,2})(?::\\d{2})?\\s*[-~到至\\s]+\\s*(\\d{1,2})(?::\\d{2})?$',
          fnc: 'setNightHours'
        },
        {
          reg: '^#*(原神|星铁|绝区零)?转生(设置)?布局\\s*(竖向|竖版|vertical|横向|横版|horizontal)$',
          fnc: 'setLayout'
        },
        {
          reg: '^#*(原神|星铁|绝区零)?转生设置$',
          fnc: 'viewConfig'
        }
      ]
    })
  }

  async relifeGs (e) {
    return this.runRelife(e, 'gs')
  }

  async relifeSr (e) {
    return this.runRelife(e, 'sr')
  }

  async relifeZzz (e) {
    return this.runRelife(e, 'zzz')
  }

  async runRelife (e, game) {
    const meta = GAME_META[game]
    const cfg = getConfig()
    const cdMinutes = cfg.relifeCD
    const userKey = String(e.user_id || '')
    const cdKey = `${game}:${userKey}`

    if (cdMinutes > 0 && !e.isMaster && userKey) {
      const expireAt = cdMap.get(cdKey) || 0
      const remainMs = expireAt - Date.now()
      if (remainMs > 0) {
        const remainMin = Math.ceil(remainMs / 60000)
        await e.reply(`每${cdMinutes}分钟只能${meta.cnName}投胎一次哦！（还需等待约${remainMin}分钟）`)
        return true
      }
    }

    const identities = game === 'gs' ? loadYaml(identityPath) : {}
    let characterList = []
    let charData = null
    let chosenName = ''

    try {
      characterList = game === 'gs'
        ? Object.keys(identities)
        : await getCharacterPool(game)

      if (!characterList.length) {
        await e.reply(`未能在已安装的数据源中读取到${meta.cnName}角色列表，请检查面板资源是否完整。`)
        return true
      }

      const tried = new Set()
      const maxAttempts = Math.min(12, characterList.length)
      while (tried.size < maxAttempts) {
        const candidate = characterList[Math.floor(Math.random() * characterList.length)]
        if (tried.has(candidate)) continue
        tried.add(candidate)
        const info = await getCharacterData(game, candidate)
        if (info) {
          charData = info
          chosenName = candidate
          break
        }
      }
    } catch (err) {
      logger?.error?.(`[${pluginName}] 读取${meta.cnName}角色数据失败`, err)
      await e.reply(err?.message || getMissingProviderHint(game))
      return true
    }

    if (!charData) {
      await e.reply(`未能在已安装的数据源中找到可用的${meta.cnName}角色资源，请检查插件面板资源是否完整。`)
      return true
    }

    const colorData = loadYaml(colorPath)
    const userIcon = await resolveUserAvatar(e, charData.faceUrl)
    const nickname = e.sender?.card || e.sender?.nickname || String(e.user_id || '旅行者')

    const payload = buildRenderPayload({
      game,
      themeMode: resolveActiveTheme(cfg),
      layoutMode: cfg.layout,
      charData,
      chosenName,
      identities,
      colorData,
      nickname,
      userKey,
      userIcon
    })

    const img = await puppeteer.screenshot(pluginName, payload)
    if (!img) {
      await e.reply(`${meta.cnName}转生卡片渲染失败，请查看控制台日志。`)
      return true
    }

    if (cdMinutes > 0 && !e.isMaster && userKey) {
      cdMap.set(cdKey, Date.now() + cdMinutes * 60 * 1000)
    }

    await e.reply(img)
    return true
  }

  async setCD (e) {
    if (!e.isMaster) return false
    const match = e.msg.match(/(\d+)$/)
    if (!match) return false
    const minutes = Math.min(1440, Math.max(0, Number(match[1])))
    const next = setConfig({ relifeCD: minutes })
    await e.reply(
      next.relifeCD === 0
        ? '已关闭转生冷却限制（原神/星铁/绝区零通用）。'
        : `已将转生冷却时间设置为 ${next.relifeCD} 分钟（各游戏独立计算）。`
    )
    return true
  }

  async setTheme (e) {
    if (!e.isMaster) return false
    const msg = e.msg.trim()
    let theme = 'vibrant'
    if (/(自动|定时|auto)$/i.test(msg)) theme = 'auto'
    else if (/(暗色|深色|dark)$/i.test(msg)) theme = 'dark'

    const next = setConfig({ theme })
    const pad = h => String(h).padStart(2, '0')
    const labelMap = {
      auto: `自动按时间切换（${pad(next.darkStartHour)}:00-${pad(next.darkEndHour)}:00 暗色，其余亮色）`,
      vibrant: '流光幻彩（vibrant）',
      dark: '暗夜流光（dark）'
    }
    await e.reply(`已切换转生卡片主题为：${labelMap[next.theme]}`)
    return true
  }

  async setNightHours (e) {
    if (!e.isMaster) return false
    const match = e.msg.match(/(\d{1,2})(?::\d{2})?\s*[-~到至\s]+\s*(\d{1,2})(?::\d{2})?$/)
    if (!match) return false
    const start = Number(match[1])
    const end = Number(match[2])
    if (start < 0 || start > 23 || end < 0 || end > 23) {
      await e.reply('小时范围需在 0 到 23 之间，例如：#转生夜间时段 19-7')
      return true
    }
    const next = setConfig({ darkStartHour: start, darkEndHour: end, theme: 'auto' })
    const pad = h => String(h).padStart(2, '0')
    await e.reply(`已开启按时间自动切换主题：${pad(next.darkStartHour)}:00 至 ${pad(next.darkEndHour)}:00 使用暗夜流光，其余时段使用流光幻彩。`)
    return true
  }

  async setLayout (e) {
    if (!e.isMaster) return false
    const isHorizontal = /(横向|横版|horizontal)$/i.test(e.msg.trim())
    const next = setConfig({ layout: isHorizontal ? 'horizontal' : 'vertical' })
    await e.reply(
      `已切换转生卡片布局为：${next.layout === 'horizontal' ? '横向宽幅（horizontal）' : '竖向海报（vertical）'}`
    )
    return true
  }

  async viewConfig (e) {
    if (!e.isMaster) return false
    const cfg = getConfig()
    const desc = cfg.relifeCD === 0 ? '无冷却' : `${cfg.relifeCD} 分钟（各游戏独立计算）`
    const pad = h => String(h).padStart(2, '0')
    const active = resolveActiveTheme(cfg)
    const activeLabel = active === 'dark' ? '暗夜流光' : '流光幻彩'
    const themeLabel = cfg.theme === 'auto'
      ? `自动切换（${pad(cfg.darkStartHour)}:00-${pad(cfg.darkEndHour)}:00 暗色，当前：${activeLabel}）`
      : (cfg.theme === 'dark' ? '暗夜流光（dark）' : '流光幻彩（vibrant）')
    const layoutLabel = cfg.layout === 'horizontal' ? '横向宽幅（horizontal）' : '竖向海报（vertical）'
    const sources = await detectDataSources()
    const fmt = list => list.length ? list.join(' → ') : '未检测到可用插件'
    await e.reply(
      `当前转生冷却时间：${desc}\n` +
      `当前卡片布局：${layoutLabel}\n` +
      `当前卡片主题：${themeLabel}\n` +
      `数据源模式：${cfg.dataSource}\n` +
      `已检测到数据源：\n` +
      `- 原神：${fmt(sources.gs)}\n` +
      `- 星铁：${fmt(sources.sr)}\n` +
      `- 绝区零：${fmt(sources.zzz)}\n` +
      '支持指令：#转生（原神）/ #星铁转生 / #绝区零转生\n' +
      '修改设置：#转生间隔 120 | #转生布局 竖向/横向 | #转生主题 自动/亮色/暗色 | #转生夜间时段 19-7'
    )
    return true
  }
}
