# 行情悬浮球 · dsh-stock-hud

A compact, draggable A-share watchlist bubble for the DeepSeek Harness (DSH) Web GUI. The bubble shows the stock's pinyin initial and current price on the current theme surface, using the theme body font size. Right-click to search and edit the watchlist, choose the rotation interval, or hide the bubble; reopen it later from **Settings → General**.

给 DeepSeek Harness Web GUI 的 A 股行情悬浮球：显示「股票名称拼音首字母 + 当前价格」，背景与字号跟随主题；可拖动、可搜索自选股，多只股票按可设置的间隔轮播。关闭后可在「设置 → 通用设置」重新打开。

![icon](icon.svg)

## 功能

- **66×66 圆形悬浮球**，只显示当前股票的首字母与价格，例如比亚迪显示 `B 73.63`；不占正文空间。
- **拼音首字母**：同飞股份 `T`、比亚迪 `B`、上证指数 `S`；首字母取自内置拼音索引。
- **实时行情**：腾讯公开行情接口，约每 5 秒刷新；停牌、无报价时显示占位符。
- **多股票轮播**：默认每 2 秒切换一只，可在右键设置中选择 `1/2/3/5/8/10/15/30/60 秒`；设置会保存在本地。
- **自选股设置**：右键点击圆球（或左键点击、聚焦后按 Enter / 空格）打开面板，支持按代码、名称、拼音搜索，添加和删除，最多 20 只。
- **拖动与位置记忆**：按住左键拖动，位置保存在浏览器本地存储中。
- **显示开关**：右键面板中的“显示悬浮球”，或 **设置 → 通用设置 → 行情悬浮球**；关闭后仍可从左侧栏底部的“行情”按钮打开设置。
- **主题适配**：使用当前主题的表面色、描边、正文与次级文字色，字号取主题正文变量。

圆球为空自选股时回退显示上证指数（首字母 `S`）。名称、涨跌幅和完整自选股列表在设置面板中查看。

## 安装 / Install

**从 npm 安装：**

```sh
dsh plugin --profile <profile> add dsh-stock-hud
```

**从 GitHub 安装：**

```sh
dsh plugin --profile <profile> add github:factyy163/dsh-stock-hud
```

将 `<profile>` 换成目标 profile 名称（例如 `desktop`）。安装后刷新 DSH 页面；若当前版本需要重启才能加载新的客户端模块，按提示重启 DSH。需要 DSH `>=0.2.2-rc.1 <0.3.0-0`。

卸载后不再显示悬浮球；自选股与位置仍保留在浏览器本地存储中，重新安装会恢复。

## 使用

1. 安装并刷新页面后，右上角出现圆球。
2. 右键圆球打开“自选股”面板：
   - 搜索框支持代码、中文名称或拼音/首字母（例如 `byd`、`比亚迪`、`gzmt`）。
   - 结果列表右侧按钮添加；自选股列表中的垃圾桶按钮删除。
   - “轮播间隔”控制多只股票时的切换速度。
   - “显示悬浮球”关闭圆球。
3. 拖动圆球到任意位置，刷新或重启后保留。
4. 圆球被关闭后，从 **设置 → 通用设置 → 行情悬浮球** 重新打开；左侧栏底部“行情”按钮也可打开自选股设置。

## 数据与隐私

- **行情**：浏览器直接请求腾讯公开行情接口 `qt.gtimg.cn`；不经过第三方中转，不需要 API Key。
- **搜索索引**：A 股代码、名称、拼音数据随插件打包，在本地查询。
- **本地存储**：自选股、圆球位置、轮播间隔、显示状态保存在浏览器 `localStorage` 的 `dsh-stock-hud:v1` 键中。
- 插件不上传账号、持仓或自选股数据；行情请求会向行情服务暴露客户端网络地址，属正常公开行情访问。
- 行情仅供参考，不构成投资建议。

## 兼容性

- DeepSeek Harness Desktop / Web `>=0.2.2-rc.1 <0.3.0-0`。
- 浏览器端 bundle，无 Host 服务、无原生依赖、无安装脚本。
- 在浅色、深色与暖色主题下使用主题 token；当前主题字号为 16px 时圆球内价格使用同一字号，较长价格会自动缩小以避免截断。

## 开发

仓库包含预构建的 `client.js` 与可重新生成它的源码：

```sh
node build.mjs
```

- `client.template.js`：客户端源码模板，内嵌搜索索引占位符。
- `stock-search.json`：A 股代码、名称、拼音索引。
- `build.mjs`：把索引注入模板，生成 `client.js`。
- `index.js`：Host 半边空实现，仅用于声明 bundle。
- `cordis.patch.yml`：插入 loader 条目 `stock-hud`。

npm 包只包含运行所需的 `client.js`、`index.js`、locale、图标、补丁和 README；构建源码留在 GitHub 仓库。

## License

MIT © 2026 zhongfu
