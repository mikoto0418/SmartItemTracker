# Zhipu Multimodal Auto Detect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改现有前端按钮文案的前提下，把截图页“自动识别”从 YOLO 检测切换为智谱多模态识别，并自动生成识别记录。

**Architecture:** 保留现有 `POST /api/captures/:id/detect` 接口和前端调用方式，只替换后端内部实现。新增一个独立的智谱多模态客户端服务，负责把截图 URL 和“已有物品类型列表”送给模型，并要求返回严格 JSON；控制器只做权限校验、去重、落库与响应组装。

**Tech Stack:** TypeScript, Express 4, PostgreSQL 15, fetch, Zhipu GLM-4.6V-Flash

---

### Task 1: 增加多模态配置与客户端

**Files:**

- Modify: `server/src/config/index.ts`
- Modify: `server/.env`
- Modify: `.env.example`
- Create: `server/src/services/multimodalClient.ts`

- [ ] **Step 1: 先写失败验证路径**

验证目标：

- 未配置 `MULTIMODAL_API_KEY` 时，自动识别接口返回明确错误
- 配置错误模型或上游异常时，错误信息能被控制器接住并返回

- [ ] **Step 2: 扩展配置读取**

新增：

- `MULTIMODAL_PROVIDER`
- `MULTIMODAL_API_KEY`
- `MULTIMODAL_MODEL`
- `MULTIMODAL_BASE_URL`
- `MULTIMODAL_TIMEOUT_MS`

- [ ] **Step 3: 实现智谱多模态客户端**

职责：

- 输入：`imageUrl`、`candidateItemTypes`、`cameraContext`
- 调智谱 OpenAI 兼容接口
- 强制模型输出 JSON
- 返回统一结构：
  - `matched: boolean`
  - `itemTypeName?: string`
  - `itemName?: string`
  - `locationDesc?: string`
  - `confidence?: number`
  - `reason?: string`

- [ ] **Step 4: 约束模型只能从已有 item_types 中选择**

提示词中明确：

- 只能从候选类型中选
- 如果图中没有明确目标，返回 `matched=false`
- 不允许发明不存在的类型

### Task 2: 替换自动识别控制器实现

**Files:**

- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/services/detectorClient.ts` 或删除其依赖入口

- [ ] **Step 1: 写失败验证**

验证目标：

- 无 key -> `503`
- 模型返回 `matched=false` -> 前端仍看到“未检测到目标”
- 模型返回合法类型 -> 自动写入 `item_records`

- [ ] **Step 2: 用多模态结果替换当前 YOLO 流程**

保留：

- 权限检查
- 截图是否已转识别检查
- 去重逻辑
- `POST /captures/:id/detect` 路由与返回结构

替换：

- `detectImage(...)`
- `DETECTOR_LABEL_MAP`
- `targetLabel` 驱动逻辑

- [ ] **Step 3: 维持兼容响应**

仍返回：

- `detected`
- `deduplicated`
- `record`

可额外补充：

- `provider: "zhipu"`
- `analysis.reason`

### Task 3: 本地验证与演示链路

**Files:**

- Create: `server/scripts/smoke/multimodal-detect-smoke.mjs`

- [ ] **Step 1: 新增最小烟雾脚本**

覆盖：

- 登录
- 取一条未转识别的截图
- 调 `/captures/:id/detect`
- 验证是否生成 `item_record_id`

- [ ] **Step 2: 运行构建**

Run:

- `npm run build --prefix server`
- `npm run build --prefix client`

Expected:

- 均成功

- [ ] **Step 3: 运行多模态烟雾验证**

Run:

- `node server/scripts/smoke/multimodal-detect-smoke.mjs`

Expected:

- 至少一条带手机截图可自动生成识别记录
