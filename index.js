import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { pluginName } from './model/config.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appsDir = path.join(__dirname, 'apps')

const apps = {}
const files = fs.readdirSync(appsDir).filter(file => file.endsWith('.js'))

for (const file of files) {
  const name = file.replace(/\.js$/, '')
  const mod = await import(pathToFileURL(path.join(appsDir, file)).href)
  const Cls = mod[name] || mod.default || Object.values(mod).find(v => typeof v === 'function')
  if (Cls) {
    apps[name] = Cls
  }
}

logger?.info?.(`[${pluginName}] 米游三游转生插件加载成功（自动适配 Mys-plugin / miao-plugin / ZZZ-Plugin）`)

export { apps }
