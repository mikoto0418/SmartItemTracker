# Camera Workbench UX Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把“摄像头管理”页优化成真正的工作台布局，让用户先看到大画面预览，再使用右侧控制区完成 USB 自动截图。

**Architecture:** 本轮只做前端页面结构优化，不改后端接口。核心实现是重构 `UsbAutoCapturePanel` 为“左预览右控制”的双栏工作台，并把 `Cameras.tsx` 调整为“上工作台下表格”的两层结构。

**Tech Stack:** React 18, TypeScript, Ant Design 5, Vite

---

## File Map

- Modify: `client/src/components/UsbAutoCapturePanel.tsx`
  - 重构工作台主布局，增加更明确的状态、最近结果和最近截图缩略图。
- Modify: `client/src/pages/Cameras.tsx`
  - 调整页面层级，突出工作台，把网络摄像头表格下沉为第二层。
- Verify: `client/src/pages/Captures.tsx`
  - 确认路由和页面描述仍然兼容，不需要结构性调整。
- Verify: `client/src/App.tsx`
  - 只做路由兼容确认，无需修改。

---

### Task 1: 重构 USB 自动截图工作台

**Files:**

- Modify: `client/src/components/UsbAutoCapturePanel.tsx`

- [ ] 把组件从“按钮在上、画面在下”的单列结构改为“双栏工作台”
- [ ] 左侧做成大预览区，未启动时显示清晰空态
- [ ] 右侧拆成四块：设备与间隔、采集控制、当前状态、最近结果
- [ ] 增加最近一次截图缩略图，成功截图后立即展示
- [ ] 保留并强化当前已有的错误提示、最近上传结果、失败自动停止逻辑

验证：

- `npm run build --prefix client`

---

### Task 2: 调整摄像头管理页层级

**Files:**

- Modify: `client/src/pages/Cameras.tsx`

- [ ] 调整页面文案，强调“USB 自动截图工作台”
- [ ] 页面顺序改为：标题 -> 工作台 -> 网络摄像头表格
- [ ] 下方网络摄像头表格保留现有筛选、刷新、增删改查
- [ ] 表格区域用更明确的小标题或说明，降低其主视觉权重

验证：

- `npm run build --prefix client`

---

### Task 3: 页面级验证

**Files:**

- Verify: `client/src/components/UsbAutoCapturePanel.tsx`
- Verify: `client/src/pages/Cameras.tsx`

- [ ] 启动前端开发服务
- [ ] 登录后台
- [ ] 打开 `/cameras`
- [ ] 确认页面第一眼先看到工作台，而不是表格
- [ ] 确认页面中能看到：大预览区、设备选择、截图间隔、控制按钮、状态区、最近结果

验证：

- `npm run build`
- 本地浏览器实际打开 `http://127.0.0.1:4173/cameras`

---

## Self-Review

- 范围只覆盖摄像头管理页体验优化
- 不改后端接口
- 不混入截图记录页重构
- 不混入 AI 识别功能
