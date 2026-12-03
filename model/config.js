import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const pluginRoot = path.resolve(__dirname, '..')
export const pluginName = path.basename(pluginRoot)
export const pluginResources = path.join(pluginRoot, 'resources')

const defConfigPath = path.join(pluginRoot, 'defSet', 'config.yaml')
const userConfigDir = path.join(pluginRoot, 'config')
const userConfigPath = path.join(userConfigDir, 'config.yaml')
const VALID_SOURCES = new Set(['auto', 'separate', 'mys'])
const VALID_THEMES = new Set(['auto', 'vibrant', 'dark'])
const VALID_LAYOUTS = new Set(['vertical', 'horizontal'])

function readYamlSafe (filePath) {
  if (!fs.existsSync(filePath)) return {}
  try {
    const data = YAML.parse(fs.readFileSync(filePath, 'utf-8'))
    return data && typeof data === 'object' ? data : {}
  } catch (err) {
    globalThis.logger?.error?.(`[${pluginName}] 读取配置失败: ${filePath}`, err)
    return {}
  }
}

function clampHour (val, fallback) {
  const num = Number(val)
  if (!Number.isFinite(num)) return fallback
  return Math.min(23, Math.max(0, Math.floor(num)))
}

function normalizeConfig (raw = {}) {
  const cd = Number(raw.relifeCD)
  const relifeCD = Number.isFinite(cd) && cd >= 0 ? Math.min(1440, Math.floor(cd)) : 120
  const dataSource = VALID_SOURCES.has(raw.dataSource) ? raw.dataSource : 'auto'
  const theme = VALID_THEMES.has(raw.theme) ? raw.theme : 'auto'
  const layout = VALID_LAYOUTS.has(raw.layout) ? raw.layout : 'vertical'
  const darkStartHour = clampHour(raw.darkStartHour, 19)
  const darkEndHour = clampHour(raw.darkEndHour, 7)
  return { ...raw, relifeCD, dataSource, theme, layout, darkStartHour, darkEndHour }
}

/**
 * 根据配置与当前时间计算实际渲染主题（vibrant | dark）
 * @param {object} cfg 配置对象
 * @param {Date} [now] 可选时间对象（便于测试）
 * @returns {'vibrant'|'dark'}
 */
export function resolveActiveTheme (cfg = getConfig(), now = new Date()) {
  if (cfg.theme === 'dark' || cfg.theme === 'vibrant') {
    return cfg.theme
  }
  const hour = now.getHours()
  const start = clampHour(cfg.darkStartHour, 19)
  const end = clampHour(cfg.darkEndHour, 7)
  if (start === end) return 'vibrant'
  const isNight = start < end
    ? (hour >= start && hour < end)
    : (hour >= start || hour < end)
  return isNight ? 'dark' : 'vibrant'
}

export function getConfig () {
  const defCfg = readYamlSafe(defConfigPath)
  const userCfg = readYamlSafe(userConfigPath)
  return normalizeConfig({ ...defCfg, ...userCfg })
}

export function setConfig (patch = {}) {
  const next = normalizeConfig({ ...getConfig(), ...patch })
  if (!fs.existsSync(userConfigDir)) {
    fs.mkdirSync(userConfigDir, { recursive: true })
  }
  fs.writeFileSync(userConfigPath, YAML.stringify(next), 'utf-8')
  return next
}
