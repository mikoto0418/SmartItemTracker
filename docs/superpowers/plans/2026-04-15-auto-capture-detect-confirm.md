# Auto Capture Detect Confirm Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让浏览器本地自动采集在截图上传后立即自动识别，并在成功时走确认小弹窗、失败时走补充提示重试链路。

**Architecture:** 后端把截图识别拆成“预览 / 确认 / 取消”三个动作，前端在 USB 自动采集面板里接入成功确认弹窗和失败补充提示，同时把截图页改造成结果查看与失败补救页。原有直接落库的 `detectCapture` 保留兼容，不作为新主流程入口。

**Tech Stack:** TypeScript, Express 4, PostgreSQL, React 18, Ant Design

---

## File Map

- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/routes/capture.ts`
- Modify: `server/src/types/index.ts`
- Modify: `client/src/services/api.ts`
- Create: `client/src/components/CaptureDetectConfirmModal.tsx`
- Create: `client/src/components/CapturePromptRetryModal.tsx`
- Modify: `client/src/components/UsbAutoCapturePanel.tsx`
- Modify: `client/src/pages/Captures.tsx`
- Create: `server/scripts/smoke/capture-detect-preview-smoke.mjs`

---

### Task 1: 增加截图识别状态字段与冒烟脚本骨架

**Files:**

- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/types/index.ts`
- Create: `server/scripts/smoke/capture-detect-preview-smoke.mjs`

- [ ] 给 `camera_captures` 增加 `detect_status`、`detect_message`、`manual_prompt_hint`
- [ ] 在共享类型里补上这三个字段
- [ ] 先写一条冒烟脚本骨架，目标是验证“预览成功返回候选，确认后才落库”

### Task 2: 后端拆出截图识别预览 / 确认 / 取消

**Files:**

- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/routes/capture.ts`

- [ ] 抽出获取截图详情、构造候选结果、创建识别记录的共用函数
- [ ] 新增 `detectCapturePreview`
- [ ] 新增 `applyCaptureDetection`
- [ ] 新增 `cancelCaptureDetection`
- [ ] 让预览失败时写入 `failed` 状态和失败原因
- [ ] 让补充提示只保存到当前截图的 `manual_prompt_hint`

### Task 3: 前端补 API 与两个弹窗组件

**Files:**

- Modify: `client/src/services/api.ts`
- Create: `client/src/components/CaptureDetectConfirmModal.tsx`
- Create: `client/src/components/CapturePromptRetryModal.tsx`

- [ ] 在 `captureApi` 里补 `detectPreview`、`applyDetect`、`cancelDetect`
- [ ] 新建成功确认小弹窗组件，包含圆角进度条、倒计时、`查看 / 确定 / 取消`
- [ ] 新建失败补充提示弹窗组件，只负责输入当前截图补充提示并触发重试

### Task 4: USB 自动采集接入新主流程

**Files:**

- Modify: `client/src/components/UsbAutoCapturePanel.tsx`

- [ ] 上传截图成功后自动调用识别预览
- [ ] 识别成功时弹出确认小窗
- [ ] 自动确认 5 秒倒计时完成后调用确认接口
- [ ] 点查看时进入详情态并允许改识别标签
- [ ] 识别失败时在面板状态区显示未识别结果

### Task 5: 截图记录页改成结果查看与失败补救

**Files:**

- Modify: `client/src/pages/Captures.tsx`

- [ ] 删除“手动转识别”按钮和弹窗
- [ ] 删除主流程“自动识别”按钮
- [ ] 根据 `item_record_id` 和 `detect_status` 展示“已识别 / 未识别 / 待处理”
- [ ] 对未识别截图提供“补充提示”入口
- [ ] 复用成功确认弹窗和失败补充提示弹窗

### Task 6: 构建与链路验证

**Files:**

- Modify: `server/scripts/smoke/capture-detect-preview-smoke.mjs`

- [ ] 完成冒烟脚本，至少覆盖“预览成功但未落库 -> 确认后落库”
- [ ] 跑 `npm run build --prefix server`
- [ ] 跑 `npm run build --prefix client`
- [ ] 跑 `node server/scripts/smoke/capture-detect-preview-smoke.mjs`
- [ ] 手动验证 USB 自动采集成功弹窗和失败补充提示链路
