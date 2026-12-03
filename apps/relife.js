import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import YAML from 'yaml'
import plugin from '../../../lib/plugins/plugin.js'
import puppeteer from '../../../lib/puppeteer/puppeteer.js'
import { getConfig, setConfig, pluginResources, pluginName } from '../model/config.js'
import {
  getCharacterPool,
  getCharacterData,
  detectDataSources,
  getMissingProviderHint
} from '../model/characterProvider.js'

const cdMap = new Map()

const identityPath = path.join(pluginResources, 'yaml', 'identity.yaml')
const colorPath = path.join(pluginResources, 'yaml', 'color.yaml')
const tplFile = path.join(pluginResources, 'html', 'relife', 'relife.html')
const cssUrl = pathToFileURL(path.join(pluginResources, 'html', 'relife', 'relife.css')).href

const GAME_META = {
  gs: {
    cnName: '原神',
    enName: 'GENSHIN IMPACT',
    descLabel: '人物身份',
    footerPrefix: 'Yunzai-Bot · Genshin Relife'
  },
  sr: {
    cnName: '星铁',
    enName: 'HONKAI: STAR RAIL',
    descLabel: '角色档案',
    footerPrefix: 'Yunzai-Bot · Star Rail Relife'
  },
  zzz: {
    cnName: '绝区零',
    enName: 'ZENLESS ZONE ZERO',
    descLabel: '代理人档案',
    footerPrefix: 'Yunzai-Bot · ZZZ Relife'
  }
}

const DEFAULT_THEME = {
  accent: '#7AE4FF',
  soft: '#D6F7FF',
  glow: 'rgba(110, 224, 255, 0.32)',
  tint: 'rgba(14, 24, 38, 0.86)'
}

function loadYaml (filePath) {
  return YAML.parse(fs.readFileSync(filePath, 'utf-8')) || {}
}

function truncateText (text, maxLen = 92) {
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

function resolveTheme (colorData, charData) {
  const raw = colorData[charData.displayElem] || colorData[charData.elemName]
  if (typeof raw === 'string') {
    return { ...DEFAULT_THEME, accent: raw }
  }
  return { ...DEFAULT_THEME, ...(raw || {}) }
}

function buildRenderPayload ({ game, charData, chosenName, identities, colorData, nickname, userKey, userIcon }) {
  const meta = GAME_META[game]
  const theme = resolveTheme(colorData, charData)

  let subtitle = ''
  let tags = []
  let descText = ''
  let rankType = 'stars'
  let stars = '★'.repeat(Math.min(5, Math.max(4, charData.star || 5)))
  let agentRank = ''

  if (game === 'gs') {
    subtitle = charData.title || '提瓦特旅人'
    tags = [
      { k: '神之眼', v: charData.elemName || '未知', primary: true },
      ...(charData.weaponTypeName ? [{ k: '武器', v: charData.weaponTypeName }] : []),
      ...(charData.allegiance ? [{ k: '所属', v: charData.allegiance }] : [])
    ]
    descText = String(identities[chosenName] || charData.desc || '提瓦特大陆的神秘旅人')
  } else if (game === 'sr') {
    subtitle = charData.allegiance ? `所属 · ${charData.allegiance}` : (charData.weaponTypeName ? `${charData.weaponTypeName}命途行者` : '银河旅人')
    tags = [
      { k: '属性', v: charData.elemName || '未知', primary: true },
      ...(charData.weaponTypeName ? [{ k: '命途', v: charData.weaponTypeName }] : []),
      ...(charData.allegiance ? [{ k: '阵营', v: charData.allegiance }] : [])
    ]
    descText = truncateText(charData.desc || '搭乘星穹列车驶向群星的旅人', 90)
  } else {
    rankType = 'agent'
    agentRank = (charData.star || 5) >= 5 ? 'S' : 'A'
    subtitle = charData.enName || charData.allegiance || 'NEW ERIDU AGENT'
    tags = [
      { k: '属性', v: charData.displayElem || charData.elemName || '未知', primary: true },
      ...(charData.weaponTypeName ? [{ k: '特性', v: charData.weaponTypeName }] : []),
      ...(charData.allegiance ? [{ k: '阵营', v: charData.allegiance }] : [])
    ]
    descText = truncateText(charData.desc || '活跃在新艾利都空洞一线的代理人', 90)
  }

  const safeSaveId = (userKey || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_')

  return {
    tplFile,
    saveId: `relife_${game}_${safeSaveId}`,
    imgType: 'png',
    cssUrl,
    game,
    eyebrowEn: meta.enName,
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
    isLongDesc: descText.length > 22,
    isExtraLongDesc: descText.length > 48,
    theme,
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
      dsc: '随机转生成原神、星穹铁道或绝区零角色（适配 Mys-plugin）',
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
        await e.reply(`未能在 Mys-plugin 中读取到${meta.cnName}角色列表，请检查面板资源是否完整。`)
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

  async viewConfig (e) {
    if (!e.isMaster) return false
    const cfg = getConfig()
    const desc = cfg.relifeCD === 0 ? '无冷却' : `${cfg.relifeCD} 分钟（各游戏独立计算）`
    const sources = await detectDataSources()
    const fmt = list => list.length ? list.join(' → ') : '未检测到可用插件'
    await e.reply(
      `当前转生冷却时间：${desc}\n` +
      `数据源模式：${cfg.dataSource}\n` +
      `已检测到数据源：\n` +
      `- 原神：${fmt(sources.gs)}\n` +
      `- 星铁：${fmt(sources.sr)}\n` +
      `- 绝区零：${fmt(sources.zzz)}\n` +
      '支持指令：#转生（原神）/ #星铁转生 / #绝区零转生\n' +
      '修改冷却：#转生间隔 120（设为 0 关闭冷却）'
    )
    return true
  }
}
