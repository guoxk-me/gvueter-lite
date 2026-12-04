# 品牌、主题与语言

使用快速开始中的 `init:project --dry-run` 查看品牌替换清单，再执行 `--apply`。默认名称与版本来自同一份 JSON；实例级设置可通过系统设置更改。部署自己的演示站时，同步调整 HTML 中的站点 URL、分享标题和预览图地址。[品牌默认值](../../src/config/brand-defaults.json) · [初始化说明](getting-started.md)

显示偏好支持 neutral、blue、emerald、violet、amber、rose 六种配色，以及舒适和紧凑密度。组件使用语义颜色变量。新增配色时同时更新偏好允许值、偏好面板选项、浅色与深色 CSS 变量，以及 HTML 中首屏恢复的允许值。刷新页面并核对首次绘制。[偏好状态](../../src/composables/use-display-preferences.ts) · [样式](../../src/styles/main.css) · [启动页面](../../index.html)

业务文案放在已有命名空间，中文和英文保持相同键及插值参数。新增整种语言时登记类型与浏览器语言识别规则，为字典增加按需加载分支，更新语言选择器、启动恢复及首屏预算。快速切换语言后检查最后一次选择与文档 lang 一致。运行 `vp run test` 校验两套字典的递归键集合。[加载入口](../../src/locales/index.ts) · [键一致性测试](../../src/locales/locales.test.ts)
