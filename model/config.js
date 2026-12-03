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
const VALID_THEMES = new Set(['vibrant', 'dark'])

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

function normalizeConfig (raw = {}) {
  const cd = Number(raw.relifeCD)
  const relifeCD = Number.isFinite(cd) && cd >= 0 ? Math.min(1440, Math.floor(cd)) : 120
  const dataSource = VALID_SOURCES.has(raw.dataSource) ? raw.dataSource : 'auto'
  const theme = VALID_THEMES.has(raw.theme) ? raw.theme : 'vibrant'
  return { ...raw, relifeCD, dataSource, theme }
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
