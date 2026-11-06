# Layouts 外壳设计预览

2026-11-05：用户选择 **A 经典侧栏**，并确认“整体更精致，保持现有结构”。本文件保存设计预览；随后用户确认将 A 版接入正式应用，布局与导航已实施，业务页面继续占位。正式入口使用 `vp run dev`，实施边界与验收见 `../contracts/application-shell.md`。

## 原型入口

`admin-template.html` 为 A 版精修预览。内容区统一为明确标注的静态占位，只通过页面标题观察导航状态。旧的三方案保留在 `layouts-comparison.html`，可从底部“原方案对照”进入。底部评审工具属于原型，不属于正式外壳。

| 部位 | 本轮设计 |
| --- | --- |
| 整体 | 全高深炭灰侧栏，右侧白色顶栏、多标签栏、浅灰内容背景 |
| 侧栏 | 保持 232px，折叠为 72px；一级菜单 14px / 42px 行高，二级菜单 13px / 38px 行高 |
| 层级 | 分组说明、二级引导线、缩进区分层次；选中行使用灰蓝底、浅色左标记 |
| 顶栏 | 保持 60px；面包屑 13px，搜索框 208×34px，工具按钮统一 34px |
| 多标签 | 44px 高，标签 30px 高 / 12px 字号；选中标签浅灰蓝，关闭按钮 22px 点击区域 |
| 内容边界 | 左右 28px 留白，8px 表面圆角、轻边框；内部仅静态占位 |
| 折叠状态 | 仅保留一级图标；二级菜单在侧栏右侧浮出，保留选中分组提示 |

菜单、标签和面包屑同步；首页固定不可关闭，关闭当前标签优先选左邻。分组展开状态在侧栏收起再展开后保留。折叠菜单支持悬停、键盘聚焦、Tab 进入子项、Esc 关闭并回到分组按钮。搜索菜单与显示偏好抽屉可交互，偏好只保留在本页内存；不调用业务 API、不写入持久化存储。

## 查看

在仓库根目录运行：

```sh
python3 -m http.server 4367 --bind 127.0.0.1 --directory docs/prototypes
```

打开 `http://127.0.0.1:4367/admin-template.html?layout=A`。

本轮截图：

- `layouts-a-refined.png`：默认展开状态。
- `layouts-a-refined-collapsed.png`：折叠后的二级菜单浮层。
- `layouts-a-refined-settings.png`：显示偏好抽屉。

`layouts-a.png`、`layouts-b.png`、`layouts-c.png` 属于上一轮外壳比较；`admin-template-*.png` 属于更早的表单内容探索，不代表当前方案。

## 验证边界

Executed：JavaScript 语法检查通过；真实 Chromium 查看 1440×960 展开、折叠浮层和偏好抽屉；1280×800 无横向溢出，侧栏 / 顶栏 / 标签栏实际尺寸为 232 / 60 / 44px，折叠为 72px。验证菜单、标签、面包屑同步，关闭当前标签切左邻，搜索过滤跳转，显示偏好隐藏与恢复标签；键盘 Tab 进入子项、Esc 关闭浮层并恢复分组焦点。另验证快速跨分组悬停不会被上一分组的延迟关闭干扰、展开状态在折叠往返后保留、内容滚动时顶栏位置固定。内容区没有表单或业务表格。

Inspected：保留 A 的既定结构，并检查截图中的层级、间距、对齐和选中状态。修改范围仅 `docs/prototypes/`。

Assumed：本轮尺寸与颜色是设计候选；用户确认的是 A 方向与保留结构，精修细节仍可调整。桌面最小宽度暂为 1120px。原型未接入正式路由、认证权限、缓存与持久化；未运行正式应用的类型检查、测试或构建，本轮结果不代表应用交付。

正式应用截图：`application-shell-a.png`（2026-11-05，实际 Vue 应用）；其余截图保留原型阶段含义。

上一轮视觉记录为 `application-shell-lite.png`：2026-11-05 按用户要求减少品牌重复与线条；功能仍为正式应用中的布局和导航。早先 A 版截图保留为设计历史。


配色确认版记录为 `application-shell-basic.png`：参考 `basic.pen` 的暖石灰与紫罗兰色调，浅色侧栏、56px 顶栏、40px 标签栏、无大卡片占位。折叠和偏好截图分别为 `application-shell-basic-collapsed.png`、`application-shell-basic-settings.png`。参考文件只读，业务页仍为占位。

Executed（basic 色调接入）：类型、Lint、格式、依赖边界检查及生产构建通过；3 项应用组件测试、开发／生产 4 项外壳浏览器测试通过。Inspected：1440px 多标签二级页面、折叠浮层与显示偏好，选中与悬停状态保持可辨。Assumed：本轮采用参考文件浅色主题；未增加深色模式，桌面最小宽度继续保留 1120px。

上一轮比例精修记录为 `application-shell-refined.png`：保留 basic 配色，侧栏 224px／折叠 72px、header 60px、标签栏 44px；细分隔线恢复区域边界，二级菜单增加短引导线。折叠截图为 `application-shell-refined-collapsed.png`。业务与占位页面保持原样。

Executed（比例精修）：类型、Lint、格式、依赖边界检查、构建及开发／生产 4 项外壳浏览器测试通过。Inspected：1440px 展开与折叠效果、线条对齐和多标签间距；不增加业务实现。

当前外壳截图为 `application-shell-account.png` 与 `application-shell-account-collapsed.png`：恢复个人信息展示块，精修折叠图标与脱离侧栏的二级浮层，折叠／展开按钮改用 Lucide panel 图标。个人信息为明确标注的示例账号，业务与认证未接入。

Executed：类型、Lint、格式、依赖边界、构建通过；3 项应用组件测试、开发／生产 4 项外壳浏览器测试通过，覆盖鼠标停留浮层间隙、移出关闭、键盘导航和个人信息弹层焦点恢复。Inspected：1440px 展开与折叠、二级菜单当前项、个人信息弹层及指定 Lucide 图标。

动画与标签菜单（2026-11-05）：侧栏宽度使用 240ms 过渡，交界按钮跟随同一网格列；二级展开为 200ms，文字和浮层轻微淡入淡出，遵循 prefers-reduced-motion。移除标签栏右侧操作按钮，改为标签右键菜单，关闭当前／其他均针对右键目标，首页不可关闭，保留标签小叉并支持 Shift+F10。Executed：verify、build、3 项应用组件测试、开发／生产 6 项浏览器测试通过；包含动画中间帧与按钮边界同步、减少动态效果、非当前标签右键操作和键盘菜单。Inspected：正式应用预览。最新无右侧操作入口截图为 `docs/prototypes/application-shell-motion.png`。
