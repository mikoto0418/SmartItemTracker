# Capture To Record Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让用户在截图记录页直接把截图转成识别记录，并在前后端显示关联状态。

**Architecture:** 在 `item_records` 增加 `source_capture_id` 作为截图来源字段，后端新增 `POST /api/captures/:id/recognize` 接口，前端在截图记录页增加“转识别”表单与状态列，在识别记录页显示来源标签。

**Tech Stack:** React 18, TypeScript, Ant Design, Express 4, PostgreSQL 15

---

## File Map

### Backend

- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/controllers/itemController.ts`
- Modify: `server/src/routes/capture.ts`
- Modify: `server/src/config/database.ts`（只复用，不改动时可跳过）
- Create: `server/scripts/smoke/capture-to-record-smoke.mjs`

### Frontend

- Modify: `client/src/services/api.ts`
- Modify: `client/src/pages/Captures.tsx`
- Modify: `client/src/pages/Records.tsx`

### Docs

- Modify: `README.md`

---

### Task 1: 先写失败的后端冒烟脚本

**Files:**

- Create: `server/scripts/smoke/capture-to-record-smoke.mjs`

- [ ] 写脚本，先调用不存在的 `POST /api/captures/:id/recognize`
- [ ] 运行脚本，确认当前版本失败点就是“接口不存在或未实现”

验证命令：

- `node server/scripts/smoke/capture-to-record-smoke.mjs`

---

### Task 2: 实现后端截图转识别接口

**Files:**

- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/controllers/itemController.ts`
- Modify: `server/src/routes/capture.ts`

- [ ] 给 `item_records` 增加 `source_capture_id`
- [ ] 给 `source_capture_id` 增加唯一索引
- [ ] 在截图列表查询里补充关联识别记录信息
- [ ] 新增 `POST /api/captures/:id/recognize`
- [ ] 接口校验截图存在、权限正确、未重复转识别
- [ ] 创建识别记录并返回完整结果

验证命令：

- `npm run build --prefix server`
- `node server/scripts/smoke/capture-to-record-smoke.mjs`

---

### Task 3: 实现前端转识别交互

**Files:**

- Modify: `client/src/services/api.ts`
- Modify: `client/src/pages/Captures.tsx`
- Modify: `client/src/pages/Records.tsx`

- [ ] 在 API 层增加 `convertCaptureToRecord`
- [ ] 在截图记录页增加状态列和“转识别”按钮
- [ ] 增加弹窗表单：物品类型、物品名称、位置、置信度
- [ ] 成功后刷新截图记录
- [ ] 在识别记录页增加“来源”展示

验证命令：

- `npm run build --prefix client`

---

### Task 4: 整体验证与文档收口

**Files:**

- Modify: `README.md`

- [ ] 更新 README，补上“截图转识别”说明
- [ ] 跑根构建
- [ ] 做一次真实页面验证：截图页转识别、记录页查看来源

验证命令：

- `npm run build`
