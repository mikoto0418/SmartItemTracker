# Find Item Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增“找东西”页面，让用户能直接查看某个物品最后位置和最近记录。

**Architecture:** 只做前端页面与路由联动，复用现有 `itemApi.getTypes`、`itemApi.getLatestLocation`、`itemApi.getRecords`。页面分为物品选择区、最后位置卡片、最近记录列表三个区域。

**Tech Stack:** React 18, TypeScript, Ant Design, React Router

---

## File Map

- Create: `client/src/pages/Finder.tsx`
- Modify: `client/src/App.tsx`
- Modify: `client/src/components/Layout.tsx`
- Modify: `README.md`

---

### Task 1: 先确认页面当前不存在

**Files:**

- Verify only

- [ ] 访问 `/finder`
- [ ] 确认当前会回到看板，说明页面还不存在

验证命令：

- 使用本地浏览器脚本访问 `http://127.0.0.1:4173/finder`

---

### Task 2: 实现找东西页面

**Files:**

- Create: `client/src/pages/Finder.tsx`

- [ ] 拉取物品类型
- [ ] 默认选中“手机”或第一个物品类型
- [ ] 加载最后位置结果
- [ ] 加载最近记录
- [ ] 做空态、加载态和刷新按钮

验证命令：

- `npm run build --prefix client`

---

### Task 3: 接入菜单和路由

**Files:**

- Modify: `client/src/App.tsx`
- Modify: `client/src/components/Layout.tsx`

- [ ] 增加 `/finder` 路由
- [ ] 增加“找东西”菜单入口

验证命令：

- `npm run build --prefix client`

---

### Task 4: 真实页面验证和文档收口

**Files:**

- Modify: `README.md`

- [ ] 验证 `/finder` 页面可进入
- [ ] 验证切换物品类型会刷新结果
- [ ] 验证最后位置卡片和最近记录能正常显示
- [ ] README 补上“找东西”页面说明

验证命令：

- `npm run build`
