# Gvueter 标识方向

2026-11-05。已选定第三轮的 A 方案（实心模块），并接入正式应用。

## 已选定方案

`gvueter-logo-workspace-v3.png` 的 A：三块纯色几何形状对应侧栏、顶栏和内容区。最终矢量为 `public/logo.svg`，32 × 32 画布、2 单位安全留白、2 单位模块间距，使用 #7C3AED。Lite 是独立版本文字，不嵌入图形。

展开侧栏显示图形与 Gvueter Lite，折叠后仅显示图形。图形固定位置，文字沿用淡入淡出过渡。浏览器图标复用同一 SVG。

Executed：`vp run verify`、`vp run build`、6 项开发/生产浏览器检查及 `git diff --check` 通过。Inspected：展开和折叠截图、生产产物中的 SVG 与 favicon 引用。未改变业务页面。

## 历史探索（未采用）

参考已检查的本地资源：
- 每日大事件（当前名为拾日）：`/Users/guoxk/me/i/every-day/public/logo.svg`，单色折带图形，页面通过 mask 使用品牌紫色。
- 前端名词库：`/Users/guoxk/me/i/frontend-glossary/public/icon.svg`，深色方形底配白色书本轮廓；页面品牌使用 Lucide book-open。

设计稿：`gvueter-logo-directions.png`。使用内置 imagegen，以两个现有标识的预览图作为风格参考生成。

- A：框架 G，后台布局语义直接，但内部短横线在小尺寸容易拥挤。
- B：折带 G，和拾日的视觉联系最强，需要避免过于接近参考图形。
- C：简化折面 G，结构最简洁，建议作为后续精修方向。

第一轮全部被否决：过于复杂，且接近参考标识。第二轮 `gvueter-logo-simple-v2.png` 的纯字母方向也未采用，用户要求体现 admin template 平台属性。历史图上的推荐标记不代表最终选择。

生成提示词要点：三列 A/B/C 的 Gvueter logo 对比板；参考折带和书本标识的单色、几何、清晰轮廓；分别探索框架 G、折带 G、模块 G；紫色 #7C3AED、深色 #1C1917、底色 #FAFAF9；展示 Gvueter Lite 横向组合、黑白版本和小尺寸示意；避免渐变、阴影、齿轮、盾牌和 Vue V 图形。Lite 作为版本文字，不嵌入图形。
