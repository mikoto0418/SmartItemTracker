# YOLO Detection Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 SmartItemTracker 增加一个最小可用的 YOLO 检测服务，并接通截图到自动识别记录的主链路。

**Architecture:** 新增独立 Python FastAPI 检测服务，Node 后端通过 `/api/captures/:id/detect` 调用它，接收检测结果后写入 `item_records`。第一版只优先支持“手机”检测，保留原来的“手动转识别”作为兜底。

**Tech Stack:** Python 3.11, FastAPI, Ultralytics YOLO, Node.js, Express, PostgreSQL

---

## File Map

### New detection service

- Create: `detector/requirements.txt`
- Create: `detector/app.py`
- Create: `detector/README.md`

### Node backend

- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/routes/capture.ts`
- Modify: `server/src/config/index.ts`
- Modify: `server/src/types/index.ts`
- Create: `server/src/services/detectorClient.ts`
- Create: `server/scripts/smoke/capture-detect-smoke.mjs`

### Frontend

- Modify: `client/src/services/api.ts`
- Modify: `client/src/pages/Captures.tsx`

### Docs

- Modify: `README.md`

---

### Task 1: 先写失败的检测冒烟脚本

**Files:**

- Create: `server/scripts/smoke/capture-detect-smoke.mjs`

- [ ] 先创建一条测试截图
- [ ] 调用尚不存在的 `/api/captures/:id/detect`
- [ ] 确认当前失败点是“接口不存在或未实现”

验证命令：

- `node server/scripts/smoke/capture-detect-smoke.mjs`

---

### Task 2: 搭一个最小 Python 检测服务

**Files:**

- Create: `detector/requirements.txt`
- Create: `detector/app.py`
- Create: `detector/README.md`

- [ ] 提供 `POST /detect`
- [ ] 输入图片 URL
- [ ] 输出 `label / confidence / bbox`
- [ ] 第一版先只返回“手机”类检测
- [ ] 本地可单独启动验证

验证命令：

- `pip install -r detector/requirements.txt`
- `uvicorn detector.app:app --host 0.0.0.0 --port 8010`

---

### Task 3: Node 后端接入检测服务

**Files:**

- Create: `server/src/services/detectorClient.ts`
- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/routes/capture.ts`
- Modify: `server/src/config/index.ts`
- Modify: `server/src/types/index.ts`

- [ ] 增加检测服务配置
- [ ] 新增 `/api/captures/:id/detect`
- [ ] 调检测服务
- [ ] 把检测结果写入 `item_records`
- [ ] 写入 `bbox` 与 `source_capture_id`
- [ ] 如果没识别到目标，返回明确结果而不是报错

验证命令：

- `npm run build --prefix server`
- `node server/scripts/smoke/capture-detect-smoke.mjs`

---

### Task 4: 前端接自动识别按钮

**Files:**

- Modify: `client/src/services/api.ts`
- Modify: `client/src/pages/Captures.tsx`

- [ ] 每条截图增加“自动识别”按钮
- [ ] 检测中给出按钮 loading
- [ ] 成功后刷新截图状态
- [ ] 无结果时显示“未检测到目标”

验证命令：

- `npm run build --prefix client`

---

### Task 5: 文档和整体验证

**Files:**

- Modify: `README.md`

- [ ] 补充检测服务启动说明
- [ ] 真实联调：截图 -> 自动识别 -> 识别记录生成
- [ ] 保证手动转识别仍然可用

验证命令：

- `npm run build`
