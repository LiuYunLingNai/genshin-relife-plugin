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
          field: 'layout',
          label: '卡片排版布局',
          bottomHelpMessage: 'vertical：竖向海报（960×1440，默认，聊天缩略图大字清晰）；horizontal：横向宽幅（1600×800）',
          component: 'Select',
          required: true,
          componentProps: {
            options: [
              { label: '竖向海报（960×1440，默认）', value: 'vertical' },
              { label: '横向宽幅（1600×800）', value: 'horizontal' }
            ]
          }
        },
        {
          field: 'theme',
          label: '卡片主题风格',
          bottomHelpMessage: 'auto：按时间自动切换（白天流光幻彩，夜间暗夜流光）；也可固定为亮色或暗色',
          component: 'Select',
          required: true,
          componentProps: {
            options: [
              { label: '按时间自动切换（白天亮色 / 夜间暗色，默认）', value: 'auto' },
              { label: '流光幻彩（始终亮色）', value: 'vibrant' },
              { label: '暗夜流光（始终暗色）', value: 'dark' }
            ]
          }
        },
        {
          field: 'darkStartHour',
          label: '夜间暗色开始时间（时）',
          bottomHelpMessage: '仅在主题为「按时间自动切换」时生效，24 小时制（0-23），默认 19 点',
          component: 'InputNumber',
          required: true,
          componentProps: {
            min: 0,
            max: 23,
            placeholder: '默认 19'
          }
        },
        {
          field: 'darkEndHour',
          label: '夜间暗色结束时间（时）',
          bottomHelpMessage: '仅在主题为「按时间自动切换」时生效，24 小时制（0-23），默认次日 7 点',
          component: 'InputNumber',
          required: true,
          componentProps: {
            min: 0,
            max: 23,
            placeholder: '默认 7'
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
          layout: data.layout,
          theme: data.theme,
          darkStartHour: data.darkStartHour,
          darkEndHour: data.darkEndHour,
          dataSource: data.dataSource
        })
        return Result.ok({}, '保存成功~')
      }
    }
  }
}
