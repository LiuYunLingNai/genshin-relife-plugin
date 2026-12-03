import { getConfig, setConfig, pluginName } from './model/config.js'

export function supportGuoba () {
  return {
    pluginInfo: {
      name: pluginName,
      title: '米游三游转生插件',
      author: 'LiuYunLingNai',
      authorLink: 'https://github.com/LiuYunLingNai',
      link: 'https://github.com/LiuYunLingNai/genshin-relife-plugin',
      isV3: true,
      isV2: false,
      description: '独立转生插件，支持原神、崩坏：星穹铁道、绝区零角色随机转生，自动兼容 Mys-plugin、miao-plugin、ZZZ-Plugin',
      icon: 'mdi:sparkles',
      iconColor: '#E84A36'
    },
    configInfo: {
      schemas: [
        {
          field: 'relifeCD',
          label: '转生冷却时间（分钟）',
          bottomHelpMessage: '普通用户单个游戏的转生间隔（原神/星铁/绝区零独立计算），设为 0 关闭冷却；主人不受限制',
          component: 'InputNumber',
          required: true,
          componentProps: {
            min: 0,
            max: 1440,
            placeholder: '默认 120 分钟'
          }
        },
        {
          field: 'theme',
          label: '卡片主题风格',
          bottomHelpMessage: 'vibrant：流光幻彩亮色风（默认推荐）；dark：暗夜流光深色风',
          component: 'Select',
          required: true,
          componentProps: {
            options: [
              { label: '流光幻彩（明亮华丽，默认）', value: 'vibrant' },
              { label: '暗夜流光（深色磨砂）', value: 'dark' }
            ]
          }
        },
        {
          field: 'dataSource',
          label: '角色数据源优先级',
          bottomHelpMessage: 'auto：自动探测（优先 Mys-plugin，缺失时回落独立插件）；separate：优先 miao-plugin / ZZZ-Plugin；mys：仅使用 Mys-plugin',
          component: 'Select',
          required: true,
          componentProps: {
            options: [
              { label: '自动探测（优先 Mys-plugin，自动回落独立插件）', value: 'auto' },
              { label: '优先独立插件（miao-plugin / ZZZ-Plugin）', value: 'separate' },
              { label: '仅使用 Mys-plugin', value: 'mys' }
            ]
          }
        }
      ],
      getConfigData () {
        return getConfig()
      },
      setConfigData (data, { Result }) {
        setConfig({
          relifeCD: data.relifeCD,
          theme: data.theme,
          dataSource: data.dataSource
        })
        return Result.ok({}, '保存成功~')
      }
    }
  }
}
