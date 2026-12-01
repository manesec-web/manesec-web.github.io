# 网址导航 — 给编码代理的执行规格

状态：可执行。工作区目前只有本文件。读完后按第 10 节的顺序实现，做到第 11 节全部通过即停止。不要改本文件，不要加本文件没有要求的功能。

本文件借用 [PhotoCraft](https://github.com/storytold/photocraft) 的架构方法，不借用它的代码、素材或产品用语。要借用的是这几条：

- 数据描述产品，界面只负责画。改一个链接或改站点标题，不改 Vue 组件。
- 分层单向依赖。纯逻辑不 import Vue，组件不写搜索规则。
- 同一份视图模型驱动两种外观（图标、列表），不写两套数据。
- 主题是一组 token。组件不写死颜色。
- 能脱离界面验证的行为，用测试锁住。构建产物是静态 HTML，开发服务器只是预览。

关键词 MUST、MUST NOT、SHOULD 的含义与 RFC 2119 相同。

---

## 1. 目标

做一个简约的网址导航站。技术栈是 Vue 3 + Vite + TypeScript。`npm run build` 产出可部署的静态文件，站点标题在构建时从 `data/setting.json` 写进 HTML。全部链接放在 `data/links.json`。

必须有的行为：

1. 顶栏贴在视口顶部。左边是站点标题，默认四个字「网址导航」，文字来自 `data/setting.json` 的 `title`。右边只有按钮：视图切换、夜间主题切换。
2. 搜索框搜索已经放进 `links.json` 的链接。匹配标题、网址、简介、标签和分类名，按相关度排序。不是网上搜索，不请求第三方搜索接口。
3. 分类有标题，例如「工具类」。顺序跟 JSON 一致。
4. 右上角可在「图标」和「列表」两种视图之间切换。这个选择跟窗口宽度无关。
5. 布局自适应：顶栏、搜索、网格和列表随宽度重排，不出现横向滚动条。窄屏时按钮保持可点。

明确不做：登录、后台编辑器、收藏夹同步、访问统计、外链健康检查、拼音词库、UI 组件库、Vue Router、Pinia、服务端。

---

## 2. 分层

```text
L3  构建与页面壳     vite.config.ts、index.html 注入、src/main.ts、src/App.vue
L2  界面             src/components/*、src/styles.css     只渲染视图模型，只发用户意图
L1  视图模型         src/model/catalog.ts                 分组、搜索、空状态。纯函数
L0  数据与校验       data/*.json、src/model/types.ts、src/model/validate.ts
```

规则：

1. L0 和 L1 MUST NOT import `vue` 或任何 DOM API。
2. 组件 MUST NOT 自己过滤链接或拼匹配分数。过滤结果只来自 `searchCatalog`。
3. 颜色、圆角、间距、字号 MUST 使用 `src/styles.css` 里的自定义属性。禁止在组件里写 `#fff`、`white` 这类颜色字面量。尺寸可以用 `px`，但必须引用变量，例如 `var(--header-h)`。
4. 站点标题、语言、默认主题、默认视图、搜索占位符只从设置对象读取。组件里不得出现写死的「网址导航」。
5. 链接的标题、网址、分类名不得写在组件里。示例数据只放在 `data/links.json`。

---

## 3. 目录

代理创建下面这些文件。已存在的 `AGENTS.md` 保持不动。

```text
data/setting.json
data/links.json
index.html
package.json
tsconfig.json
tsconfig.node.json
vite.config.ts
src/main.ts
src/App.vue
src/env.d.ts
src/styles.css
src/model/types.ts
src/model/validate.ts
src/model/search.ts
src/model/catalog.ts
src/model/search.test.ts
src/components/TopBar.vue
src/components/SearchBox.vue
src/components/CategoryBlock.vue
src/components/LinkIcon.vue
src/components/LinkList.vue
src/components/EmptyState.vue
public/favicon.svg
```

`npm run build` 的产物目录是 `dist/`。`dist` 不提交规则由 `.gitignore` 覆盖（忽略 `node_modules/` 和 `dist/`）。

---

## 4. 数据契约

### 4.1 `data/setting.json`

```json
{
  "title": "网址导航",
  "description": "常用链接",
  "lang": "zh-Hans",
  "defaultTheme": "system",
  "defaultView": "icon",
  "searchPlaceholder": "搜索链接"
}
```

| 字段 | 约束 |
| --- | --- |
| `title` | 非空字符串，去掉首尾空白后至少 1 个字符。页面 `<title>` 和顶栏左侧可见文字都用它。 |
| `description` | 字符串。写入 `<meta name="description">`。 |
| `lang` | 非空字符串。写入 `<html lang>`。 |
| `defaultTheme` | `light`、`dark`、`system` 之一。 |
| `defaultView` | `icon` 或 `list`。 |
| `searchPlaceholder` | 非空字符串。 |

### 4.2 `data/links.json`

```json
{
  "categories": [
    {
      "id": "tools",
      "title": "工具类",
      "items": [
        {
          "id": "github",
          "title": "GitHub",
          "url": "https://github.com",
          "description": "代码托管",
          "icon": "",
          "tags": ["代码", "git"]
        },
        {
          "id": "mdn",
          "title": "MDN",
          "url": "https://developer.mozilla.org",
          "description": "Web 文档",
          "icon": "",
          "tags": ["文档", "web"]
        }
      ]
    },
    {
      "id": "read",
      "title": "阅读",
      "items": [
        {
          "id": "wikipedia",
          "title": "维基百科",
          "url": "https://zh.wikipedia.org",
          "description": "开放百科",
          "icon": "",
          "tags": ["百科"]
        }
      ]
    }
  ]
}
```

示例至少包含 3 个分类、8 个条目。分类名使用简体中文，其中必须有一个标题恰好是「工具类」。网址使用真实、公开、`https://` 的站点。`icon` 留空字符串，界面用首字图示。不要下载或提交第三方图标文件。

校验规则（构建前和测试里都要执行）：

- 根对象只有 `categories` 数组，且数组非空。
- 每个分类有非空 `id`、非空 `title`、`items` 数组。`items` 允许为空，空分类在界面上不渲染。
- 每个条目有非空 `id`、非空 `title`、`url`、`description`（可为空字符串）、`icon`（可为空字符串）、`tags`（字符串数组，可为空）。
- `url` 必须能被 `new URL` 解析，协议只能是 `http:` 或 `https:`。
- 分类 `id` 全局唯一，条目 `id` 全局唯一。比较时区分大小写。
- 未知字段忽略，不报错。缺字段或类型不对时，`validateCatalog` 返回错误列表，`vite build` 以非 0 退出。

---

## 5. 纯逻辑

### 5.1 类型

`src/model/types.ts` 导出 `Setting`、`LinkItem`、`Category`、`Catalog`、`ThemePreference`（`light` | `dark` | `system`）、`ViewMode`（`icon` | `list`）、`ScoredItem`、`SearchGroup`。

`SearchGroup` 是 `{ id, title, items: ScoredItem[] }`。`ScoredItem` 在 `LinkItem` 上增加 `score: number` 和 `ranges: { field: "title"; start: number; end: number }[]`。`ranges` 只用在标题高亮。没有标题命中时为空数组。

### 5.2 文本规范化

`normalize(value)`：

1. `String(value).normalize("NFKC")`
2. 转成小写（使用默认 Unicode 小写，不引入库）
3. 把连续空白压成一个空格并去掉首尾空白

不删除中文，不转拼音。

### 5.3 搜索

`searchCatalog(catalog, rawQuery): SearchGroup[]`，定义在 `src/model/search.ts`。

查询为空或只有空白：每个非空分类原样返回，条目保持 JSON 顺序，`score` 为 0，`ranges` 为空。

查询不为空：

1. 用规范化后的查询按空格切开，得到 token 列表。连续空格不会产生空 token。
2. 每条链接带上所属分类标题，构成五个字段：`title` 权重 8，`tags` 连成一个空格分隔字符串后权重 5，`url` 权重 4，`description` 权重 2，分类 `title` 权重 1。比较前都先 `normalize`。
3. 一个 token 对一个字段的分数，取第一条命中的规则：
   - 字段等于 token：`100 * 权重`
   - 字段以 token 开头：`70 * 权重`
   - 字段包含 token：`40 * 权重`
   - 否则若 token 长度大于等于 2，且 token 的每个字符按顺序出现在字段里（子序列）：`15 * 权重`
   - 否则：`0`
4. token 的分数是它在五个字段上的最大值。任一 token 分数为 0，则该链接被排除。
5. 链接总分是各 token 分数之和。若规范化后的完整查询（不含人为拆词）是标题的子串，再加 20。
6. 标题高亮：在原始 `title` 上找规范化查询的连续子串。比较时逐字符做 NFKC 和小写，但 `start`/`end` 是原始字符串的 UTF-16 下标，`end` 为开区间。找不到连续子串则 `ranges` 为空，不高亮子序列。
7. 分类内部按 `score` 降序。分数相同则保持 JSON 里的相对顺序。
8. 丢掉没有命中的分类。分类之间仍保持 JSON 顺序。

「智能」只指上述行为：不区分大小写、跨字段、多词同时满足、标题优先、允许少量跳字。不要接入网络，不要加入拼音库或模糊搜索库。

### 5.4 测试

`src/model/search.test.ts` 用 Vitest，直接构造 catalog，不读文件系统，不挂载组件。至少覆盖：

- 空查询保持分类顺序和条目顺序。
- `git` 命中标题 GitHub，且排在只在简介里含 git 的条目前面。
- `github.com` 命中网址。
- 标签 `文档` 命中带该标签的条目。
- 查询 `工具类` 命中该分类下的全部条目，不命中其他分类。
- 两个 token 是「与」关系：`github 文档` 在没有一条链接同时满足时结果为空。
- 大小写不敏感：`MDN` 与 `mdn` 结果相同。
- 无命中时返回空数组。
- 标题里能形成连续子串时 `ranges` 落在原始标题上。

校验函数另测一条：坏的 `url`（`javascript:alert(1)`）和重复 `id` 都会产生错误。

---

## 6. 界面

简约。系统字体：`system-ui, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`。线框卡片，1px 边框，很轻的阴影。不要渐变背景，不要大面积插画，不要引入图标字体或图标包。按钮里的图形用内联 SVG。

### 6.1 顶栏

`TopBar.vue` 是 `header`，`position: sticky; top: 0; z-index: 20`。背景使用 `color-mix` 或半透明 token，并加 `backdrop-filter: blur(12px)`。底部 1px 边框。考虑 `env(safe-area-inset-top)`，避免贴住刘海。

结构：

- 左侧：一级标题，文本是 `setting.title`。它是页面上唯一的 `h1`。
- 右侧：一组按钮，从左到右是「图标」「列表」「主题」。
- 窄屏时（最大宽度 720px）顶栏变成两行：第一行仍是标题在左、三个按钮在右；第二行是通栏搜索框。宽屏时搜索框在标题和按钮之间，占据剩余宽度，最大宽度 36rem，水平居中。

按钮是 `button type="button"`。视图按钮用 `aria-pressed`。当前视图的按钮处于按下态。主题按钮的 `aria-pressed` 在解析后的主题为 dark 时为 true。每个按钮有可见的 `aria-label`（「图标视图」「列表视图」「切换夜间主题」）。点击区域不小于 36×36 CSS 像素。

图标视图的 SVG 是四个小方块。列表视图是三条横线。主题在亮色下画月亮，在暗色下画太阳。图形颜色用 `currentColor`。

### 6.2 搜索框

受控输入。占位符用 `setting.searchPlaceholder`。`type="search"`。

- 按下 `/` 且焦点不在输入、文本域或可编辑元素上时，聚焦搜索框并 `preventDefault`。
- 搜索框聚焦时按下 `Escape`：有内容则清空，无内容则失焦。
- 输入时立即更新结果，不去抖到看不出来。不发网络请求。
- 结果数量用一段文字放在搜索框下方，例如「3 个链接」。查询为空时不显示这段文字。
- 无结果时渲染 `EmptyState`，文案「没有匹配的链接」，并提供一个「清空搜索」按钮。

### 6.3 图标视图与列表视图

两种视图都按 `SearchGroup` 渲染。分类标题是 `h2`，来自 JSON 的 `title`。

图标视图 `LinkIcon.vue`：CSS grid，`repeat(auto-fill, minmax(7.5rem, 1fr))`，间距使用 token。卡片是 `<a>`，内容垂直排列：首字图示、标题、主机名。主机名用 `URL` 解析后的 `hostname`，去掉开头的 `www.`。标题最多两行，溢出省略。

列表视图 `LinkList.vue`：每条是横行 `<a>`。从左到右：首字图示、标题和简介、主机名。窄于 720px 时主机名换到标题下方，行不横向溢出。

链接在新标签打开：`target="_blank"` 且 `rel="noopener noreferrer"`。

`icon` 非空时用 `<img alt="">` 显示该地址，加载失败则退回首字。`icon` 为空时不请求任何外部图片。首字是标题的第一个字素（`for...of` 或 `Array.from` 取第一个码位序列）。底色由 `id` 的简单哈希映射到 6 个低饱和 token（`--swatch-1` 到 `--swatch-6`），亮暗主题各有一套。

标题高亮：按 `ranges` 把命中片段包进 `<mark>`。`mark` 只用主题 token，继承字号。

### 6.4 主题

`html[data-theme="light|dark"]` 切换 token。解析规则：

1. 若 `localStorage["nav.theme"]` 是 `light` 或 `dark`，用该值。
2. 否则看 `setting.defaultTheme`。`system` 时跟随 `prefers-color-scheme`，并监听变化。
3. 用户点击主题按钮后，写入与当前解析结果相反的 `light` 或 `dark`，不再跟随系统，直到清掉这把键。本规格不提供「回到系统」的第三个状态。

首屏主题 MUST 在 CSS 和 Vue 挂载前生效，避免闪白。在 `index.html` 里放一段同步脚本，只做上面的读取并设置 `data-theme`。脚本必须先于样式表之后、应用脚本之前执行也可以，只要首屏不先画错主题。禁止把未校验的存储值写进 HTML。只接受 `light` 和 `dark`。

视图偏好存在 `localStorage["nav.view"]`，只接受 `icon` 和 `list`。没有存储时用 `setting.defaultView`。视图可以在挂载后再生效。

存储键只有这两把。读写包在 `src/main.ts` 旁的小函数里，失败（隐私模式抛错）时忽略，退回设置默认值。

### 6.5 自适应

- 页面最大宽度 72rem，水平居中，左右留白随宽度从 16px 增到 32px。
- 不设置会导致整页横向滚动的固定宽度。卡片、行、搜索框的最大宽度是 100%。
- 宽屏：顶栏一行，图标网格自动增加列数。
- 720px 及以下：顶栏两行，图标网格仍用 `auto-fill`，列数自然变少。列表行改为纵向信息堆叠。
- 键盘焦点使用 `:focus-visible` 轮廓，颜色取 `--focus`。不能只靠颜色区分当前视图，按下态还要有边框或底色变化。

正文对比度按普通文字 4.5:1 来选 token。暗色背景不是纯黑，亮色背景不是纯白刺眼即可，用第 8 节的值。

---

## 7. 静态编译

Vite 的 `root` 是项目根。`base` 设为 `'./'`，以便放到子目录。

`vite.config.ts` 读取并校验 `data/setting.json` 和 `data/links.json`。校验失败时插件在 `buildStart` 抛错，开发和构建都要失败。

`transformIndexHtml` 必须把设置写进 HTML：

- `<html lang="...">`
- `<title>` 为设置里的 `title`，并对 `<`、`&` 做转义
- `<meta name="description" content="...">`，内容同样转义
- `<script type="application/json" id="nav-setting">` 放入设置 JSON
- `<script type="application/json" id="nav-links">` 放入链接 JSON

应用启动时只从这两个 script 标签 `JSON.parse`。不再 `fetch` JSON，这样打开构建后的页面不依赖额外数据文件。开发时同一插件注入同样的标签，所以开发和生产读到的结构一致。

Vue 应用的 `<title>` 不在运行时改写。改标题的步骤是改 `data/setting.json` 后重新构建。改链接同样重新构建，因为链接 JSON 被编译进 `index.html`。

`package.json` 脚本：

- `dev`：`vite`
- `build`：`vue-tsc -b && vite build`。若 `vue-tsc -b` 因工程过小配置别扭，可以改成 `vue-tsc --noEmit && vite build`，但类型检查必须在打包前失败。
- `test`：`vitest run`
- `preview`：`vite preview`

依赖保持很少：`vue`、`vite`、`@vitejs/plugin-vue`、`typescript`、`vue-tsc`、`vitest`。不要加入 UI 框架、CSS 框架、路由、状态库、搜索库。

`tsconfig` 打开 `strict`。`src/env.d.ts` 包含 `vite/client` 的引用。

---

## 8. 主题 token

把下面的值放进 `src/styles.css` 的 `:root`（亮色）和 `html[data-theme="dark"]`。组件只使用变量名。

亮色：

- `--bg: #f4f5f6`
- `--header: #f4f5f6ee`
- `--text: #1c1f24`
- `--muted: #5c6570`
- `--card: #ffffff`
- `--line: #e3e6ea`
- `--accent: #2f5bd0`
- `--mark: #ffe8a3`
- `--focus: #2f5bd0`
- `--swatch-1` … `--swatch-6`：`#d9e4f5` `#e5efd8` `#f5e6d4` `#f3dbe3` `#e3e0f5` `#d8f0ee`

暗色：

- `--bg: #14171a`
- `--header: #14171aee`
- `--text: #ebedf0`
- `--muted: #a7b0ba`
- `--card: #1d2126`
- `--line: #2d333b`
- `--accent: #9db7f5`
- `--mark: #5c4b1e`
- `--focus: #9db7f5`
- `--swatch-1` … `--swatch-6`：`#2a3a52` `#303a2c` `#43382c` `#432e36` `#332f46` `#243c3a`

共用：`--header-h: 4rem`，`--radius: 12px`，`--shadow: 0 1px 2px #1c1f2414`，`--gap: 12px`。暗色阴影可改为 `0 1px 2px #00000055`。

`mark` 的文字颜色继承 `--text`。暗色下不要用亮黄底配白字。

---

## 9. 组件边界

| 文件 | 职责 |
| --- | --- |
| `App.vue` | 读注入的 JSON、持有查询字符串、主题、视图，调用 `searchCatalog`，拼页面 |
| `TopBar.vue` | 标题、搜索槽、三个按钮。通过事件向外报告视图和主题切换 |
| `SearchBox.vue` | 输入框。`modelValue` + `update:modelValue` |
| `CategoryBlock.vue` | 一个 `h2` 加上图标网格或列表 |
| `LinkIcon.vue` / `LinkList.vue` | 单条链接的一种外观 |
| `EmptyState.vue` | 无结果 |

`App.vue` 在设置或链接校验失败时不挂载导航，整页只显示「数据无效」和第一条错误信息。正常构建下注入的数据已经校验过，这条是防手工改坏 `index.html`。

首字图示和主机名格式化可以放在 `src/model/display.ts`，保持纯函数，组件不复制哈希逻辑。这个文件仍属 L1。

---

## 10. 实现顺序

按编号做。不要并行改出另一套结构。

1. 初始化 `package.json`、TypeScript、Vite、Vue 插件和 Vitest。安装依赖。
2. 写入 `data/setting.json` 和 `data/links.json`（满足第 4 节）。
3. 写类型、`validate.ts`、`search.ts`、`display.ts` 和测试。先让 `npm test` 通过。
4. 写 Vite 插件：读 JSON、校验、注入 HTML。故意放一个坏 URL 时 `npm run build` 必须失败，然后改回合法数据。
5. 写 `styles.css` 和组件。接上主题脚本和 `localStorage`。
6. 跑第 11 节。失败就修，不要放宽测试或删掉校验。

---

## 11. 完成标准

代理在结束前运行：

```sh
npm test
npm run build
```

两者都必须退出码 0。然后用 `npm run preview` 打开构建结果，在浏览器里核对。没有浏览器工具时，用预览地址做能做的检查，并在结束说明里写明哪些条目没在浏览器里点过。

必须为真：

1. 构建产物 `dist/index.html` 的 `<title>` 和顶栏 `h1` 都是 `setting.json` 的 `title`。把标题改成别的字符串并重新构建后，两处一起变。核对完把标题改回「网址导航」并再构建一次。
2. `dist/index.html` 里能找到 `id="nav-links"`，且其中含有「工具类」。页面上的分类标题来自这份 JSON，而不是组件里的常量。
3. 顶栏在向下滚动后仍停在视口顶部。左侧是标题，右侧是图标、列表、主题三个按钮。
4. 点击主题按钮，页面在亮色和暗色之间切换，刷新后保持。再测另一项：清空 `nav.theme` 且 `defaultTheme` 为 `system` 时，跟随系统。
5. 点击图标和列表按钮，同一批分类和链接更换外观，刷新后保持。两种视图在约 390px 和约 1280px 宽度下都没有整页横向滚动。
6. 搜索「工具」只留下标题或分类相关的分组；清空后全部分类回来。搜索一个显然不存在的词，出现空状态。「git」能找到 GitHub，且大小写不影响结果。
7. 链接在新标签打开。首字图示在 `icon` 为空时不产生图片网络请求。
8. `/` 聚焦搜索，`Escape` 清空搜索。按钮可用键盘聚焦。

---

## 12. 停止

第 11 节通过后停止。不要加编辑模式、拖拽排序、国际化框架、PWA、访问计数或在线图标服务。不要把示例链接写进 Vue 文件来「先看效果」。不要修改本规格来迁就实现；实现迁就规格。若某一条无法在当前环境验证，在最终说明里列出未验证项和原因。
