import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { pluginRoot, pluginName, getConfig } from './config.js'

const ELEM_MAP_GS = {
  pyro: '火',
  hydro: '水',
  anemo: '风',
  electro: '雷',
  dendro: '草',
  cryo: '冰',
  geo: '岩'
}

const WEAPON_MAP_GS = {
  sword: '单手剑',
  catalyst: '法器',
  bow: '弓',
  claymore: '双手剑',
  polearm: '长柄武器'
}

const ZZZ_ELEM_MAP = {
  200: '物理',
  201: '火',
  202: '冰',
  203: '电',
  205: '以太',
  physical: '物理',
  fire: '火',
  ice: '冰',
  electric: '电',
  ether: '以太'
}

const ZZZ_PROFESSION_MAP = {
  1: '强攻',
  2: '击破',
  3: '异常',
  4: '支援',
  5: '防护',
  6: '命破',
  attack: '强攻',
  stun: '击破',
  anomaly: '异常',
  support: '支援',
  defense: '防护',
  rupture: '命破'
}

const IMG_EXTS = ['.webp', '.png', '.jpg', '.jpeg']

const runtimeCache = {
  mys: null,
  miao: null,
  zzzNative: new Map(),
  pools: new Map()
}

/** 获取 plugins 根目录（允许测试注入覆盖） */
function getPluginsDir (customPluginsDir) {
  return customPluginsDir || path.resolve(pluginRoot, '..')
}

/** 大小写不敏感查找插件目录 */
function findPluginDir (candidates, customPluginsDir) {
  const pluginsDir = getPluginsDir(customPluginsDir)
  if (!fs.existsSync(pluginsDir)) return null

  for (const name of candidates) {
    const direct = path.join(pluginsDir, name)
    if (fs.existsSync(direct)) return direct
  }

  const lowerSet = new Set(candidates.map(c => c.toLowerCase()))
  const entries = fs.readdirSync(pluginsDir)
  const matched = entries.find(entry => lowerSet.has(entry.toLowerCase()))
  return matched ? path.join(pluginsDir, matched) : null
}

function toLocalFileUrl (baseDir, relPath) {
  if (!relPath) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(relPath)) return relPath
  const cleanRel = String(relPath).replace(/^\/+/, '')
  const absPath = path.join(baseDir, cleanRel)
  if (!fs.existsSync(absPath)) return ''
  return pathToFileURL(absPath).href
}

function firstExistingFileUrl (paths = []) {
  for (const absPath of paths) {
    if (absPath && fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      return pathToFileURL(absPath).href
    }
  }
  return ''
}

function firstImageInDir (dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return ''
  try {
    if (!fs.statSync(dirPath).isDirectory()) return ''
    const file = fs.readdirSync(dirPath).find(f => IMG_EXTS.includes(path.extname(f).toLowerCase()))
    return file ? pathToFileURL(path.join(dirPath, file)).href : ''
  } catch {
    return ''
  }
}

function readJsonSafe (filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'))
  } catch {
    return null
  }
}

export function cleanDesc (raw = '') {
  return String(raw)
    .replace(/<\/?br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function normalizeGsElem (elem = '') {
  const key = String(elem).toLowerCase()
  return ELEM_MAP_GS[key] || String(elem || '')
}

function normalizeGsWeapon (weapon = '') {
  const key = String(weapon).toLowerCase()
  return WEAPON_MAP_GS[key] || String(weapon || '')
}

/* ============================================================================
 * 通用 meta-{game} 文件直读器（适用于 Mys-plugin / miao-plugin / ZZZ-Plugin 任意带 meta 目录的插件）
 * ============================================================================ */

function resolveMetaMedia (resDir, game, charName, imgs = {}, travelerElem = '') {
  let splashUrl = toLocalFileUrl(resDir, imgs.splash)
  let faceUrl = toLocalFileUrl(resDir, imgs.face)
  let cardUrl = toLocalFileUrl(resDir, imgs.card)

  const charDir = path.join(resDir, `meta-${game}`, 'character', charName, 'imgs')
  if (!splashUrl) {
    splashUrl = firstExistingFileUrl(IMG_EXTS.map(ext => path.join(charDir, `splash${ext}`)))
  }
  if (!faceUrl) {
    faceUrl = firstExistingFileUrl(IMG_EXTS.map(ext => path.join(charDir, `face${ext}`)))
  }

  if (game === 'gs') {
    if (!cardUrl) {
      const cardCandidates = [
        ...IMG_EXTS.map(ext => path.join(charDir, `card${ext}`)),
        ...(travelerElem
          ? IMG_EXTS.map(ext => path.join(resDir, 'meta-gs', 'character', '旅行者', travelerElem, `imgs`, `card${ext}`))
          : []),
        ...IMG_EXTS.map(ext => path.join(resDir, 'meta-gs', 'character', '旅行者', 'anemo', 'imgs', `card${ext}`))
      ]
      cardUrl = firstExistingFileUrl(cardCandidates) || splashUrl
    }
  } else if (game === 'sr') {
    cardUrl =
      toLocalFileUrl(resDir, 'common/bg/bg-sr.webp') ||
      cardUrl ||
      toLocalFileUrl(resDir, 'meta-sr/character/common/imgs/card.webp') ||
      splashUrl
  } else if (game === 'zzz') {
    cardUrl = cardUrl || splashUrl
  }

  return { cardUrl, splashUrl, faceUrl }
}

function getPoolFromMetaDir (resDir, game) {
  const metaCharDir = path.join(resDir, `meta-${game}`, 'character')
  const indexData = readJsonSafe(path.join(metaCharDir, 'data.json'))
  const names = []
  const seen = new Set()

  const tryAdd = (name) => {
    if (!name || seen.has(name)) return
    if (game === 'sr' && /Pro$/i.test(name)) return
    const { splashUrl, cardUrl } = resolveMetaMedia(resDir, game, name)
    if (!splashUrl || !cardUrl) return
    seen.add(name)
    names.push(name)
  }

  if (indexData && typeof indexData === 'object') {
    for (const item of Object.values(indexData)) {
      if (item?.name) tryAdd(item.name)
    }
  } else if (fs.existsSync(metaCharDir)) {
    for (const entry of fs.readdirSync(metaCharDir)) {
      if (['common', '旅行者'].includes(entry)) continue
      const full = path.join(metaCharDir, entry)
      if (fs.statSync(full).isDirectory()) tryAdd(entry)
    }
  }

  return names
}

function getCharFromMetaDir (resDir, game, charName, providerLabel) {
  const metaCharDir = path.join(resDir, `meta-${game}`, 'character')
  if (!fs.existsSync(metaCharDir)) return null

  const indexData = readJsonSafe(path.join(metaCharDir, 'data.json')) || {}
  const listEntry = Object.values(indexData).find(
    item => item?.name === charName || item?.fullName === charName || item?.abbr === charName
  )

  const dirName = listEntry?.name || charName
  const isTraveler = game === 'gs' && ['空', '荧', '旅行者'].includes(dirName)
  const detailPath = isTraveler
    ? path.join(metaCharDir, '旅行者', 'anemo', 'data.json')
    : path.join(metaCharDir, dirName, 'data.json')
  const detail = readJsonSafe(detailPath) || {}

  if (!listEntry && !Object.keys(detail).length) return null

  const merged = { ...listEntry, ...detail }
  const travelerElem = isTraveler ? (merged.elem || 'anemo') : ''
  const { cardUrl, splashUrl, faceUrl } = resolveMetaMedia(resDir, game, dirName, merged.imgs || {}, travelerElem)

  if (!cardUrl || !splashUrl) return null

  const elemName = game === 'gs' ? normalizeGsElem(merged.elem) : String(merged.elem || '')
  const displayElem = game === 'zzz' ? String(merged.elementName || elemName) : elemName
  const weaponTypeName = game === 'gs' ? normalizeGsWeapon(merged.weapon) : String(merged.weapon || '')
  const displayName = game === 'zzz' ? String(merged.fullName || merged.name || charName) : String(merged.name || charName)

  return {
    game,
    provider: providerLabel,
    name: displayName,
    shortName: String(merged.name || charName),
    enName: game === 'zzz' ? String(merged.enName || '') : '',
    title: String(merged.title || ''),
    elem: String(merged.elem || ''),
    elemName,
    displayElem,
    star: Number(merged.star) || 5,
    weaponTypeName,
    allegiance: String(merged.allegiance || ''),
    desc: cleanDesc(merged.desc || ''),
    cardUrl,
    splashUrl,
    faceUrl
  }
}

/* ============================================================================
 * Provider 1: Mys-plugin（支持 gs / sr / zzz）
 * ============================================================================ */

async function loadMysProvider (customPluginsDir) {
  if (!customPluginsDir && runtimeCache.mys !== null) return runtimeCache.mys

  const mysDir = findPluginDir(['Mys-plugin', 'mys-plugin'], customPluginsDir)
  if (!mysDir) {
    if (!customPluginsDir) runtimeCache.mys = false
    return false
  }

  const modelFile = path.join(mysDir, 'lib', 'components', 'Panel', 'model', 'index.js')
  const pathFile = path.join(mysDir, 'lib', 'components', 'Panel', 'tools', 'path.js')
  const initFile = path.join(mysDir, 'lib', 'components', 'Panel', 'initialize.js')
  const fallbackResDir = path.join(mysDir, 'lib', 'components', 'Panel', 'resources')

  let provider = {
    name: 'Mys-plugin',
    resDir: fallbackResDir,
    Character: null,
    initializePanelMetadata: null,
    initializedGames: new Set()
  }

  if (fs.existsSync(modelFile) && fs.existsSync(pathFile) && fs.existsSync(initFile)) {
    try {
      const [{ Character }, { panelPath }, { initializePanelMetadata }] = await Promise.all([
        import(pathToFileURL(modelFile).href),
        import(pathToFileURL(pathFile).href),
        import(pathToFileURL(initFile).href)
      ])
      provider.Character = Character
      provider.resDir = path.join(panelPath, 'resources')
      provider.initializePanelMetadata = initializePanelMetadata
    } catch (err) {
      globalThis.logger?.warn?.(`[${pluginName}] 导入 Mys-plugin 模型失败，降级为资源目录直读`, err?.message || err)
    }
  }

  if (!fs.existsSync(provider.resDir)) {
    if (!customPluginsDir) runtimeCache.mys = false
    return false
  }

  if (!customPluginsDir) runtimeCache.mys = provider
  return provider
}

async function mysGetPool (provider, game) {
  if (provider.Character) {
    const collect = () => {
      const names = []
      provider.Character.forEach(char => {
        if (!char?.name) return
        if (game === 'sr' && /Pro$/i.test(char.name)) return
        const { splashUrl, cardUrl } = resolveMetaMedia(provider.resDir, game, char.name, char.getImgs() || {})
        if (!splashUrl || !cardUrl) return
        names.push(char.name)
      }, 'official', game)
      return names
    }

    let list = collect()
    if (!list.length && provider.initializePanelMetadata && !provider.initializedGames.has(game)) {
      await provider.initializePanelMetadata(game)
      provider.initializedGames.add(game)
      list = collect()
    }
    if (list.length) return list
  }

  return getPoolFromMetaDir(provider.resDir, game)
}

async function mysGetChar (provider, game, charName) {
  if (provider.Character) {
    let char = provider.Character.get(charName, game)
    if (!char && provider.initializePanelMetadata && !provider.initializedGames.has(game)) {
      await provider.initializePanelMetadata(game)
      provider.initializedGames.add(game)
      char = provider.Character.get(charName, game)
    }

    if (char) {
      const data = char.getData('name,title,elem,elemName,star,weapon,weaponTypeName,allegiance,desc')
      const detail = char.detail || {}
      const { cardUrl, splashUrl, faceUrl } = resolveMetaMedia(
        provider.resDir,
        game,
        char.name,
        char.getImgs() || {},
        char.isTraveler ? char.elem : ''
      )
      if (cardUrl && splashUrl) {
        const displayName = game === 'zzz' ? (detail.fullName || data.name || charName) : (data.name || charName)
        const displayElem = game === 'zzz' ? (detail.elementName || data.elemName || '') : (data.elemName || '')
        const resolvedWeapon = data.weaponTypeName || (game === 'gs' ? normalizeGsWeapon(data.weapon || detail.weapon) : (data.weapon || detail.weapon || ''))
        return {
          game,
          provider: provider.name,
          name: displayName,
          shortName: data.name || charName,
          enName: game === 'zzz' ? (detail.enName || '') : '',
          title: data.title || '',
          elem: data.elem || '',
          elemName: data.elemName || '',
          displayElem,
          star: Number(data.star) || 5,
          weaponTypeName: resolvedWeapon,
          allegiance: data.allegiance || '',
          desc: cleanDesc(data.desc || detail.desc || ''),
          cardUrl,
          splashUrl,
          faceUrl
        }
      }
    }
  }

  return getCharFromMetaDir(provider.resDir, game, charName, provider.name)
}

/* ============================================================================
 * Provider 2: miao-plugin（支持 gs / sr，以及部分含 meta-zzz 的魔改版）
 * ============================================================================ */

async function loadMiaoProvider (customPluginsDir) {
  if (!customPluginsDir && runtimeCache.miao !== null) return runtimeCache.miao

  const miaoDir = findPluginDir(['miao-plugin', 'Miao-Plugin'], customPluginsDir)
  if (!miaoDir) {
    if (!customPluginsDir) runtimeCache.miao = false
    return false
  }

  const resDir = path.join(miaoDir, 'resources')
  if (!fs.existsSync(resDir)) {
    if (!customPluginsDir) runtimeCache.miao = false
    return false
  }

  const provider = {
    name: 'miao-plugin',
    resDir,
    Character: null
  }

  // 尝试加载 miao-plugin 的 Character 模型；若失败则自动降级为直接读取 resources/meta-* 文件
  const modelFile = path.join(miaoDir, 'models', 'index.js')
  if (fs.existsSync(modelFile)) {
    try {
      const mod = await import(pathToFileURL(modelFile).href)
      if (mod?.Character) provider.Character = mod.Character
    } catch {
      try {
        const mod = await import('#miao.models')
        if (mod?.Character) provider.Character = mod.Character
      } catch {}
    }
  }

  if (!customPluginsDir) runtimeCache.miao = provider
  return provider
}

async function miaoGetPool (provider, game) {
  if (provider.Character) {
    try {
      const names = []
      provider.Character.forEach(char => {
        if (!char?.name) return
        if (game === 'sr' && /Pro$/i.test(char.name)) return
        const { splashUrl, cardUrl } = resolveMetaMedia(provider.resDir, game, char.name, char.getImgs?.() || {})
        if (!splashUrl || !cardUrl) return
        names.push(char.name)
      }, 'official', game)
      if (names.length) return names
    } catch {}
  }

  return getPoolFromMetaDir(provider.resDir, game)
}

async function miaoGetChar (provider, game, charName) {
  if (provider.Character) {
    try {
      const char = provider.Character.get(charName, game)
      if (char) {
        const data = char.getData('name,title,elem,elemName,star,weaponTypeName,allegiance,desc')
        const detail = char.detail || {}
        const { cardUrl, splashUrl, faceUrl } = resolveMetaMedia(
          provider.resDir,
          game,
          char.name,
          char.getImgs?.() || {},
          char.isTraveler ? char.elem : ''
        )
        if (cardUrl && splashUrl) {
          return {
            game,
            provider: provider.name,
            name: game === 'zzz' ? (detail.fullName || data.name || charName) : (data.name || charName),
            shortName: data.name || charName,
            enName: game === 'zzz' ? (detail.enName || '') : '',
            title: data.title || '',
            elem: data.elem || '',
            elemName: data.elemName || '',
            displayElem: game === 'zzz' ? (detail.elementName || data.elemName || '') : (data.elemName || ''),
            star: Number(data.star) || 5,
            weaponTypeName: data.weaponTypeName || '',
            allegiance: data.allegiance || '',
            desc: cleanDesc(data.desc || detail.desc || ''),
            cardUrl,
            splashUrl,
            faceUrl
          }
        }
      }
    } catch {}
  }

  return getCharFromMetaDir(provider.resDir, game, charName, provider.name)
}

/* ============================================================================
 * Provider 3: ZZZ-Plugin（适配 ZZZure/ZZZ-Plugin 等独立绝区零插件）
 * ============================================================================ */

function buildZzzElementLookup (zzzDir) {
  const file = path.join(zzzDir, 'resources', 'map', 'ElementData.json')
  const rows = readJsonSafe(file)
  const map = new Map()
  if (Array.isArray(rows)) {
    for (const row of rows) {
      const et = String(row.element_type ?? '')
      const sub = String(row.sub_element_type ?? '0')
      if (!et) continue
      map.set(`${et}:${sub}`, { zh: row.zh || '', zhSub: row.zh_sub || row.zh || '' })
      if (sub === '0' && !map.has(et)) {
        map.set(et, { zh: row.zh || '', zhSub: row.zh_sub || row.zh || '' })
      }
    }
  }
  return map
}

function parseZzzPartnerEntry (idKey, raw, elemLookup = new Map()) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id || raw.avatar_id || idKey || '')
  const shortName = String(raw.name || raw.name_mi18n || raw.full_name || raw.fullName || '').trim()
  if (!shortName) return null

  const fullName = String(raw.full_name || raw.fullName || shortName).trim()
  const enName = String(raw.en_name || raw.enName || raw.code_name || '').trim()

  const rawElem = raw.ElementType ?? raw.element_name ?? raw.elementName ?? raw.element ?? raw.elem ?? raw.element_type ?? ''
  const subElem = String(raw.SubElementType ?? raw.sub_element_type ?? '0')
  const lookedUp = elemLookup.get(`${rawElem}:${subElem}`) || elemLookup.get(String(rawElem))
  const elemKey = String(rawElem).toLowerCase()
  const elemName = lookedUp?.zh || ZZZ_ELEM_MAP[rawElem] || ZZZ_ELEM_MAP[elemKey] || String(rawElem || '')
  const displayElem = String(
    raw.special_element || raw.element_name || raw.elementName || lookedUp?.zhSub || elemName
  )

  const rawProf = raw.WeaponType ?? raw.profession ?? raw.weapon ?? raw.avatar_profession ?? ''
  const profKey = String(rawProf).toLowerCase()
  const weaponTypeName = ZZZ_PROFESSION_MAP[rawProf] || ZZZ_PROFESSION_MAP[profKey] || String(rawProf || '')

  const rawRarity = String(raw.Rarity ?? raw.rarity ?? raw.star ?? '').toUpperCase()
  const star = rawRarity === 'A' || rawRarity === '4' ? 4 : 5

  const allegiance = String(raw.Camp || raw.camp_name || raw.camp || raw.faction || raw.allegiance || '').trim()
  const hitType = String(raw.HitType || raw.hit_type || '').trim()
  const spriteId = String(raw.sprite_id || raw.spriteId || '').trim()
  let desc = cleanDesc(raw.desc || raw.description || raw.profile || '')
  if (!desc) {
    const parts = []
    if (allegiance) parts.push(`隶属于「${allegiance}」`)
    if (displayElem && weaponTypeName) parts.push(`${displayElem}属性${weaponTypeName}代理人`)
    if (hitType) parts.push(`擅长${hitType}打击`)
    desc = parts.length ? `${fullName}，${parts.join('，')}。` : `${fullName}，活跃在新艾利都空洞一线的代理人。`
  }

  return {
    id,
    spriteId,
    name: fullName,
    shortName,
    enName,
    elemName,
    displayElem,
    star,
    weaponTypeName,
    allegiance,
    desc,
    raw
  }
}

async function resolveZzzNativeMedia (provider, entry) {
  const { zzzDir, downloadApi } = provider
  const resDir = path.join(zzzDir, 'resources')
  const imgDir = path.join(resDir, 'images')
  const names = [...new Set([entry.shortName, entry.name, entry.id].filter(Boolean))]

  // 1. 优先查自定义面板图目录 resources/images/panel/<角色名>/
  let splashUrl = ''
  for (const n of names) {
    splashUrl = firstImageInDir(path.join(imgDir, 'panel', n))
    if (splashUrl) break
  }

  // 2. 常见立绘本地目录探测
  if (!splashUrl) {
    const subDirs = [
      'role_vertical_painting',
      'vertical_painting',
      'splash',
      'avatar_vertical',
      'character',
      'panel',
      'avatar'
    ]
    const candidates = []
    for (const sub of subDirs) {
      for (const n of names) {
        for (const ext of IMG_EXTS) {
          candidates.push(path.join(imgDir, sub, `${n}${ext}`))
          candidates.push(path.join(imgDir, sub, n, `splash${ext}`))
        }
      }
    }
    splashUrl = firstExistingFileUrl(candidates)
  }

  // 3. 按需延迟调用 ZZZ-Plugin 内置 download.js 获取（或读取其本地缓存的）官方角色立绘
  const ensureDownloadApi = async () => {
    if (provider.downloadApi !== undefined) return provider.downloadApi
    if (!provider.downloadFile || !fs.existsSync(provider.downloadFile)) {
      provider.downloadApi = null
      return null
    }
    try {
      provider.downloadApi = await import(pathToFileURL(provider.downloadFile).href)
    } catch {
      provider.downloadApi = null
    }
    return provider.downloadApi
  }

  if (!splashUrl && entry.id) {
    const api = await ensureDownloadApi()
    if (api?.getRoleImage) {
      try {
        const localPath = await api.getRoleImage(Number(entry.id))
        if (localPath && fs.existsSync(localPath)) {
          splashUrl = pathToFileURL(localPath).href
        }
      } catch {}
    }
  }

  // 4. 回落到 PartnerId2Data 中自带的立绘 URL（若有）
  if (!splashUrl) {
    const urlField = entry.raw.role_vertical_painting || entry.raw.vertical_painting || entry.raw.splash || entry.raw.icon
    if (typeof urlField === 'string' && /^https?:\/\//i.test(urlField)) {
      splashUrl = urlField
    }
  }

  // 头像查找
  let faceUrl = ''
  const faceCandidates = []
  for (const sub of ['avatar', 'role_square_avatar', 'square_avatar', 'face']) {
    for (const n of names) {
      for (const ext of IMG_EXTS) {
        faceCandidates.push(path.join(imgDir, sub, `${n}${ext}`))
      }
    }
  }
  faceUrl = firstExistingFileUrl(faceCandidates)
  if (!faceUrl && entry.id) {
    const api = await ensureDownloadApi()
    if (api?.getSquareAvatar) {
      try {
        const localPath = await api.getSquareAvatar(Number(entry.id))
        if (localPath && fs.existsSync(localPath)) {
          faceUrl = pathToFileURL(localPath).href
        }
      } catch {}
    }
  }
  faceUrl = faceUrl || splashUrl

  return {
    cardUrl: splashUrl,
    splashUrl,
    faceUrl
  }
}

async function loadZzzPluginProvider (customPluginsDir) {
  const cacheKey = customPluginsDir || '__default__'
  if (runtimeCache.zzzNative.has(cacheKey)) return runtimeCache.zzzNative.get(cacheKey)

  const zzzDir = findPluginDir(['ZZZ-Plugin', 'zzz-plugin', 'ZZZero-Plugin'], customPluginsDir)
  if (!zzzDir) {
    runtimeCache.zzzNative.set(cacheKey, false)
    return false
  }

  const resDir = path.join(zzzDir, 'resources')
  const hasMetaZzz = fs.existsSync(path.join(resDir, 'meta-zzz', 'character'))

  const mapCandidates = [
    path.join(resDir, 'map', 'PartnerId2Data.json'),
    path.join(zzzDir, 'data', 'PartnerId2Data.json'),
    path.join(resDir, 'data', 'PartnerId2Data.json')
  ]
  const mapFile = mapCandidates.find(p => fs.existsSync(p))
  const elemLookup = buildZzzElementLookup(zzzDir)
  const entries = new Map()

  if (mapFile) {
    const rawMap = readJsonSafe(mapFile)
    if (Array.isArray(rawMap)) {
      for (const item of rawMap) {
        const parsed = parseZzzPartnerEntry(item?.id, item, elemLookup)
        if (parsed) entries.set(parsed.shortName, parsed)
      }
    } else if (rawMap && typeof rawMap === 'object') {
      for (const [key, item] of Object.entries(rawMap)) {
        const parsed = parseZzzPartnerEntry(key, item, elemLookup)
        if (parsed) entries.set(parsed.shortName, parsed)
      }
    }
  }

  const downloadFile = path.join(zzzDir, 'dist', 'lib', 'download.js')
  const hasDownloadApi = fs.existsSync(downloadFile)

  if (!hasMetaZzz && !entries.size) {
    runtimeCache.zzzNative.set(cacheKey, false)
    return false
  }

  const provider = {
    name: 'ZZZ-Plugin',
    zzzDir,
    resDir,
    hasMetaZzz,
    entries,
    hasDownloadApi,
    downloadFile: hasDownloadApi ? downloadFile : '',
    downloadApi: undefined
  }
  runtimeCache.zzzNative.set(cacheKey, provider)
  return provider
}

function zzzPluginGetPool (provider) {
  if (provider.hasMetaZzz) {
    const metaList = getPoolFromMetaDir(provider.resDir, 'zzz')
    if (metaList.length) return metaList
  }

  const list = []
  for (const entry of provider.entries.values()) {
    // 若具备 download.js 且存在 spriteId，则可直接纳入角色池（抽中时按需读取/下载立绘）
    if (provider.hasDownloadApi && entry.spriteId) {
      list.push(entry.shortName)
      continue
    }
    const resDir = path.join(provider.zzzDir, 'resources')
    const imgDir = path.join(resDir, 'images')
    const names = [...new Set([entry.shortName, entry.name, entry.id].filter(Boolean))]
    const hasLocalPanel = names.some(n => Boolean(firstImageInDir(path.join(imgDir, 'panel', n))))
    const hasUrl = typeof (entry.raw.role_vertical_painting || entry.raw.vertical_painting || entry.raw.splash) === 'string'
    if (hasLocalPanel || hasUrl) {
      list.push(entry.shortName)
    }
  }
  return list
}

async function zzzPluginGetChar (provider, charName) {
  if (provider.hasMetaZzz) {
    const metaChar = getCharFromMetaDir(provider.resDir, 'zzz', charName, provider.name)
    if (metaChar) return metaChar
  }

  let entry = provider.entries.get(charName)
  if (!entry) {
    for (const item of provider.entries.values()) {
      if (item.name === charName || item.shortName === charName || item.id === String(charName)) {
        entry = item
        break
      }
    }
  }
  if (!entry) return null

  const { cardUrl, splashUrl, faceUrl } = await resolveZzzNativeMedia(provider, entry)
  if (!splashUrl) return null

  return {
    game: 'zzz',
    provider: provider.name,
    name: entry.name,
    shortName: entry.shortName,
    enName: entry.enName,
    title: '',
    elem: entry.elemName,
    elemName: entry.elemName,
    displayElem: entry.displayElem,
    star: entry.star,
    weaponTypeName: entry.weaponTypeName,
    allegiance: entry.allegiance,
    desc: entry.desc,
    cardUrl,
    splashUrl,
    faceUrl
  }
}

/* ============================================================================
 * 统一调度：按配置优先级链依次尝试各数据源
 * ============================================================================ */

function getProviderOrder (game, mode = 'auto') {
  if (mode === 'mys') return ['mys']
  if (mode === 'separate') {
    return game === 'zzz' ? ['zzz', 'miao', 'mys'] : ['miao', 'mys']
  }
  // auto: 优先 Mys-plugin，缺失时自动回落到独立插件（miao-plugin / ZZZ-Plugin）
  return game === 'zzz' ? ['mys', 'zzz', 'miao'] : ['mys', 'miao']
}

async function resolveActiveProviders (game, options = {}) {
  const mode = options.dataSource || getConfig().dataSource || 'auto'
  const customPluginsDir = options.pluginsDir
  const order = getProviderOrder(game, mode)
  const active = []

  for (const kind of order) {
    if (kind === 'mys') {
      const p = await loadMysProvider(customPluginsDir)
      if (p) active.push({ kind, provider: p })
    } else if (kind === 'miao') {
      const p = await loadMiaoProvider(customPluginsDir)
      if (p) active.push({ kind, provider: p })
    } else if (kind === 'zzz') {
      const p = await loadZzzPluginProvider(customPluginsDir)
      if (p) active.push({ kind, provider: p })
    }
  }
  return active
}

export function getMissingProviderHint (game) {
  if (game === 'zzz') {
    return '未找到绝区零角色数据源，请安装 Mys-plugin 或 ZZZ-Plugin 后重试。'
  }
  const cn = game === 'sr' ? '星铁' : '原神'
  return `未找到${cn}角色数据源，请安装 Mys-plugin 或 miao-plugin 后重试。`
}

/**
 * 获取指定游戏可用角色列表（自动适配 Mys-plugin / miao-plugin / ZZZ-Plugin）
 */
export async function getCharacterPool (game, options = {}) {
  const cacheKey = `${options.pluginsDir || '__default__'}:${options.dataSource || getConfig().dataSource || 'auto'}:${game}`
  if (!options.noCache && runtimeCache.pools.has(cacheKey)) {
    return runtimeCache.pools.get(cacheKey)
  }

  const providers = await resolveActiveProviders(game, options)
  if (!providers.length) {
    throw new Error(getMissingProviderHint(game))
  }

  for (const { kind, provider } of providers) {
    let list = []
    if (kind === 'mys') list = await mysGetPool(provider, game)
    else if (kind === 'miao') list = await miaoGetPool(provider, game)
    else if (kind === 'zzz') list = zzzPluginGetPool(provider)

    if (list.length) {
      if (!options.noCache) runtimeCache.pools.set(cacheKey, list)
      return list
    }
  }

  return []
}

/**
 * 获取指定游戏角色详情与图片 URL（自动按优先级探测数据源）
 */
export async function getCharacterData (game, charName, options = {}) {
  const providers = await resolveActiveProviders(game, options)
  if (!providers.length) {
    throw new Error(getMissingProviderHint(game))
  }

  for (const { kind, provider } of providers) {
    let info = null
    if (kind === 'mys') info = await mysGetChar(provider, game, charName)
    else if (kind === 'miao') info = await miaoGetChar(provider, game, charName)
    else if (kind === 'zzz') info = await zzzPluginGetChar(provider, charName)

    if (info) return info
  }

  return null
}

/** 检测当前环境各游戏命中的数据源（便于调试或 #转生设置 展示） */
export async function detectDataSources (options = {}) {
  const result = {}
  for (const game of ['gs', 'sr', 'zzz']) {
    const providers = await resolveActiveProviders(game, options)
    result[game] = providers.map(p => p.provider.name)
  }
  return result
}

export async function getGenshinCharacter (charName, options = {}) {
  return getCharacterData('gs', charName, options)
}
