# genshin-relife-plugin

适用于 **Yunzai-Bot V3 / TRSS-Yunzai** 的独立**米游三游转生**插件（基于 `flower-plugin` 的转生灵感重构与扩展），支持**原神**、**崩坏：星穹铁道**、**绝区零**角色随机转生，并**同时自动适配 `Mys-plugin` 与独立安装的 `miao-plugin` / `ZZZ-Plugin`**。

## 安装命令

在 Yunzai-Bot 根目录下执行：

```bash
git clone --depth=1 https://github.com/LiuYunLingNai/genshin-relife-plugin.git ./plugins/genshin-relife-plugin/
```

如遇 GitHub 访问较慢，可使用常见镜像加速：

```bash
git clone --depth=1 https://gh-proxy.com/https://github.com/LiuYunLingNai/genshin-relife-plugin.git ./plugins/genshin-relife-plugin/
```

安装完成后重启 Yunzai 即可生效（无需额外安装 npm 依赖）。

### 更新命令

```bash
cd ./plugins/genshin-relife-plugin && git pull
```

## 指令一览

| 指令 | 权限 | 说明 |
| --- | --- | --- |
| `转生` / `#转生` / `#原神转生` | 所有人 | 随机转生为一名原神角色 |
| `星铁转生` / `#星铁转生` / `*转生` / `#崩铁转生` / `#星穹铁道转生` | 所有人 | 随机转生为一名星穹铁道角色 |
| `绝区零转生` / `#绝区零转生` / `%转生` / `#绝区转生` / `#zzz转生` | 所有人 | 随机转生为一名绝区零代理人 |
| `#转生设置` | 主人 | 查看当前冷却时间、卡片布局、卡片主题、数据源模式及已检测到的插件数据源 |
| `#转生间隔 60` / `#转生CD 0` | 主人 | 设置冷却时间（分钟，设为 `0` 关闭冷却；三个游戏独立计算 CD） |
| `#转生布局 竖向` / `横向` | 主人 | 切换卡片布局（`vertical` 竖向海报 / `horizontal` 横向宽幅） |
| `#转生主题 自动` / `亮色` / `暗色` | 主人 | 切换卡片主题（`auto` 按时间自动切换 / `vibrant` 流光幻彩 / `dark` 暗夜流光） |
| `#转生夜间时段 19-7` | 主人 | 设置自动切换的夜间暗色时段（24 小时制，默认 `19:00-07:00`） |

## 多插件自动适配说明

插件内置多数据源探测链（`model/characterProvider.js`），会根据当前已安装的插件自动选择可用数据源：

| 游戏 | 默认探测顺序（`dataSource: auto`） | 独立安装支持情况 |
| --- | --- | --- |
| 原神 (`gs`) | `Mys-plugin` → `miao-plugin` | 仅装 `miao-plugin` 即可正常使用 |
| 星铁 (`sr`) | `Mys-plugin` → `miao-plugin` | 仅装 `miao-plugin` 即可正常使用 |
| 绝区零 (`zzz`) | `Mys-plugin` → `ZZZ-Plugin` → `miao-plugin` | 仅装 `ZZZ-Plugin` 即可正常使用（兼容 `meta-zzz` 与 `PartnerId2Data.json`） |

- 可在 **锅巴面板（Guoba-Plugin）** 或 `config/config.yaml` 中配置：
  - `relifeCD`：普通用户单游戏转生冷却时间（默认 `120` 分钟，主人不受限制）
  - `layout`：`vertical`（默认，竖向海报 `960×1440`）、`horizontal`（横向宽幅 `1600×800`）
  - `theme`：`auto`（默认，按时间自动切换白天亮色/夜间暗色）、`vibrant`（始终流光幻彩）、`dark`（始终暗夜流光）
  - `darkStartHour` / `darkEndHour`：自动模式的夜间暗色起止小时（默认 `19` 到次日 `7`）
  - `dataSource`：`auto`（自动优先 `Mys-plugin`）、`separate`（优先独立插件 `miao-plugin` / `ZZZ-Plugin`）、`mys`（仅用 `Mys-plugin`）
- 规则优先级为 `1000`（高于 `flower-plugin` 的 `1680`），与 `flower-plugin` 共存时会自动优先由本插件接管。

## 致谢与许可

- 原神转生创意与初始人物身份文案源自 [Nwflower/flower-plugin](https://github.com/Nwflower/flower-plugin)（遵循木兰宽松许可证第 2 版 MulanPSL-2.0）。
- 角色元数据与立绘资源读取自用户本地已安装的 `Mys-plugin`、`miao-plugin` 或 `ZZZ-Plugin`。
