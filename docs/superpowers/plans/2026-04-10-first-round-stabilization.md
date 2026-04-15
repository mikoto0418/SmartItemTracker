# SmartItemTracker First-Round Stabilization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复第一轮会直接影响演示稳定性、权限正确性和构建可信度的核心问题，让项目从“原型后台”进入“可稳定演示”的状态。

**Architecture:** 本轮不引入新业务模块，不碰模型能力，重点做三件事：把摄像头权限真正落到读取链路、把 Redis/MinIO 的“可选依赖”处理成真实可降级、把 CI/README 调整到和真实代码一致。实现上尽量复用现有控制器结构，在 `server` 侧增加少量通用服务函数，避免把逻辑散落进多个控制器。

**Tech Stack:** TypeScript, React 18, Express 4, PostgreSQL 15, Redis 7, MinIO, Docker Compose, GitHub Actions

---

## File Map

### Existing files to modify

- `server/src/config/database.ts`
  - 当前只暴露 `pool.query()` 和 `getClient()`，本轮需要补齐统一事务用法。
- `server/src/config/redis.ts`
  - 当前默认假设 Redis 可用，本轮需要补成“连接失败时可安全 no-op”的缓存门面。
- `server/src/config/minio.ts`
  - 当前默认假设 MinIO 可用，本轮需要补成“初始化状态可判断、上传失败可明确响应”的对象存储门面。
- `server/src/controllers/cameraController.ts`
  - 当前列表/详情查询未按用户权限过滤。
- `server/src/controllers/itemController.ts`
  - 当前记录列表、最后位置查询未按用户权限过滤；本地手机识别入库依赖 MinIO 时无显式保护。
- `server/src/controllers/dashboardController.ts`
  - 当前统计接口未按权限口径说明；权限更新事务不安全。
- `.github/workflows/ci.yml`
  - 当前不会真实安装 `client` 和 `server` 依赖。
- `README.md`
  - 当前存在 Swagger、部署链路、功能描述与真实实现不一致的问题。

### Files to create

- `server/src/services/accessScope.ts`
  - 集中处理“当前用户可访问哪些摄像头”的查询与 SQL 条件拼装。
- `server/scripts/smoke/permissions-smoke.mjs`
  - 本地冒烟脚本，验证管理员/普通用户在摄像头与记录接口上的返回差异。
- `server/scripts/smoke/runtime-degradation.mjs`
  - 本地冒烟脚本，验证 Redis/MinIO 不可用时服务是否仍能稳定响应。

### Existing files that need verification only

- `server/src/routes/camera.ts`
  3- `client/src/pages/Users.tsx`

---

## Round 1 Scope

本计划只覆盖以下 6 个交付结果：

1. 普通用户读取摄像头、识别记录、最后位置时只能看到自己有权限的数据。
2. 摄像头权限批量更新使用真实事务。
3. Redis 不可用时缓存逻辑安全降级，不再把主流程打挂。
4. MinIO 不可用时对象存储逻辑有明确策略，不再出现“启动说能继续、接口实际报错”的失配。
5. CI 能真实安装并构建前后端。
6. README 与真实代码、真实运行方式一致。

不在本轮范围内：

- 真正的 AI 检测模型接入
- RTSP/HLS 播放闭环
- UI 重构
- 自动化单元测试体系全面建设

---

### Task 1: 抽出统一的摄像头访问范围服务

**Files:**

- Create: `server/src/services/accessScope.ts`
- Modify: `server/src/controllers/cameraController.ts`
- Modify: `server/src/controllers/itemController.ts`
- Modify: `server/src/controllers/dashboardController.ts`
- Test: `server/scripts/smoke/permissions-smoke.mjs`

- [ ] **Step 1: 在新服务文件中定义访问范围函数签名**

```ts
import { query } from "../config/database";

export interface AuthUserScope {
  id: number;
  role: string;
}

export const isAdminUser = (user?: AuthUserScope | null) =>
  user?.role === "admin";
```

- [ ] **Step 2: 实现“获取当前用户可访问摄像头 ID 列表”函数**

```ts
export const getAccessibleCameraIds = async (user: AuthUserScope) => {
  if (isAdminUser(user)) {
    return null;
  }

  const result = await query(
    `SELECT camera_id
       FROM user_camera_permissions
      WHERE user_id = $1 AND can_view = true`,
    [user.id],
  );

  return result.rows.map((row: { camera_id: number }) => row.camera_id);
};
```

- [ ] **Step 3: 实现“把权限范围拼到查询条件里”的通用函数**

```ts
export const appendCameraScope = (
  user: AuthUserScope,
  cameraColumn: string,
  whereConditions: string[],
  params: any[],
  paramIndex: number,
  accessibleCameraIds: number[] | null,
) => {
  if (isAdminUser(user) || accessibleCameraIds === null) {
    return paramIndex;
  }

  if (accessibleCameraIds.length === 0) {
    whereConditions.push("1 = 0");
    return paramIndex;
  }

  whereConditions.push(`${cameraColumn} = ANY($${paramIndex})`);
  params.push(accessibleCameraIds);
  return paramIndex + 1;
};
```

- [ ] **Step 4: 在本地编译确认新服务可被控制器引用**

Run: `npm run build --prefix server`  
Expected: `tsc` 成功退出，未出现导入错误或类型错误

- [ ] **Step 5: Commit**

```bash
git add server/src/services/accessScope.ts server/src/controllers/cameraController.ts server/src/controllers/itemController.ts server/src/controllers/dashboardController.ts
git commit -m "refactor(server): extract camera access scope helpers"
```

---

### Task 2: 把权限过滤真正落到读取链路

**Files:**

- Modify: `server/src/controllers/cameraController.ts`
- Modify: `server/src/controllers/itemController.ts`
- Modify: `server/src/controllers/dashboardController.ts`
- Modify: `server/src/controllers/authController.ts`
- Test: `server/scripts/smoke/permissions-smoke.mjs`

- [ ] **Step 1: 在摄像头列表接口中接入访问范围**

```ts
const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
paramIndex = appendCameraScope(
  req.user!,
  "c.id",
  whereConditions,
  params,
  paramIndex,
  accessibleCameraIds,
);
```

- [ ] **Step 2: 在识别记录列表与最后位置接口中接入访问范围**

```ts
const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
paramIndex = appendCameraScope(
  req.user!,
  "ir.camera_id",
  whereConditions,
  params,
  paramIndex,
  accessibleCameraIds,
);
```

- [ ] **Step 3: 明确仪表盘统计的权限口径**

```ts
const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
// 管理员看全量；普通用户只统计自己有权限的 camera_id
```

说明：

- 如果当前仪表盘要维持“管理员专用”，就把前端页面显式限制为管理员入口。
- 如果保留普通用户可见，就必须让统计结果只基于其可访问摄像头。

- [ ] **Step 4: 校正 `getCurrentUser` 返回，明确前端可以据此判断角色**

```ts
res.json({
  success: true,
  data: {
    id: result.rows[0].id,
    username: result.rows[0].username,
    email: result.rows[0].email,
    role: result.rows[0].role,
    avatar_url: result.rows[0].avatar_url,
    last_login: result.rows[0].last_login,
  },
});
```

- [ ] **Step 5: 写权限冒烟脚本，验证管理员与普通用户视图不同**

```js
const adminLogin = await fetch("http://localhost:5000/api/auth/login", {
  /* admin */
});
const userLogin = await fetch("http://localhost:5000/api/auth/login", {
  /* user */
});
// 对比 /api/cameras 与 /api/items 返回的 total/data.length
```

- [ ] **Step 6: 跑冒烟脚本确认读取链路权限生效**

Run: `node server/scripts/smoke/permissions-smoke.mjs`  
Expected:

- 管理员可看到全部数据
- 普通用户未授权时返回空列表
- 给普通用户授权 1 个摄像头后，只能看到该摄像头及其记录

- [ ] **Step 7: Commit**

```bash
git add server/src/controllers/cameraController.ts server/src/controllers/itemController.ts server/src/controllers/dashboardController.ts server/src/controllers/authController.ts server/scripts/smoke/permissions-smoke.mjs
git commit -m "fix(server): enforce camera permissions on read APIs"
```

---

### Task 3: 把权限更新改成真实事务

**Files:**

- Modify: `server/src/config/database.ts`
- Modify: `server/src/controllers/dashboardController.ts`
- Test: `server/scripts/smoke/permissions-smoke.mjs`

- [ ] **Step 1: 在数据库配置中补事务辅助函数**

```ts
export const withTransaction = async <T>(
  runner: (client: PoolClient) => Promise<T>,
) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await runner(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
```

- [ ] **Step 2: 在权限更新接口里改用 `withTransaction`**

```ts
await withTransaction(async (client) => {
  await client.query("DELETE FROM user_camera_permissions WHERE user_id = $1", [
    user_id,
  ]);

  for (const perm of permissions) {
    await client.query(
      `INSERT INTO user_camera_permissions (user_id, camera_id, can_view, can_control)
       VALUES ($1, $2, $3, $4)`,
      [user_id, perm.camera_id, perm.can_view, perm.can_control],
    );
  }
});
```

- [ ] **Step 3: 给权限更新补最小输入保护**

```ts
if (!Array.isArray(permissions)) {
  return res
    .status(400)
    .json({ success: false, error: "permissions 必须为数组" });
}
```

- [ ] **Step 4: 重新运行权限冒烟脚本**

Run: `node server/scripts/smoke/permissions-smoke.mjs`  
Expected: 权限保存后再次读取能稳定反映最新结果，不出现部分写入

- [ ] **Step 5: Commit**

```bash
git add server/src/config/database.ts server/src/controllers/dashboardController.ts
git commit -m "fix(server): use real transaction for permission updates"
```

---

### Task 4: 让 Redis 和 MinIO 真正可降级

**Files:**

- Modify: `server/src/config/redis.ts`
- Modify: `server/src/config/minio.ts`
- Modify: `server/src/controllers/cameraController.ts`
- Modify: `server/src/controllers/dashboardController.ts`
- Modify: `server/src/controllers/itemController.ts`
- Test: `server/scripts/smoke/runtime-degradation.mjs`

- [ ] **Step 1: 为 Redis 增加“是否可用”状态和安全包装**

```ts
let redisReady = false;

export const connectRedis = async () => {
  await redisClient.connect();
  redisReady = true;
};

export const getCache = async (key: string) => {
  if (!redisReady) return null;
  const data = await redisClient.get(key);
  return data ? JSON.parse(data) : null;
};
```

- [ ] **Step 2: 为 MinIO 增加初始化状态与显式错误**

```ts
let minioReady = false;

export const ensureMinioBucket = async () => {
  const bucketExists = await minioClient.bucketExists(config.minio.bucketName);
  if (!bucketExists) {
    await minioClient.makeBucket(config.minio.bucketName, "us-east-1");
  }
  minioReady = true;
};

export const assertMinioReady = () => {
  if (!minioReady) {
    throw new Error("Object storage is unavailable");
  }
};
```

- [ ] **Step 3: 在上传 base64 图片前调用状态保护**

```ts
export const uploadBase64Image = async (
  dataUrl: string,
  objectPrefix = "records",
) => {
  assertMinioReady();
  // 原有上传逻辑继续
};
```

- [ ] **Step 4: 在本地识别入库接口里把依赖错误转成明确响应**

```ts
if (
  typeof image_path === "string" &&
  isDataUrl(image_path) &&
  !isMinioReady()
) {
  return res.status(503).json({
    success: false,
    error: "对象存储不可用，暂时无法保存截图，请稍后重试",
  });
}
```

- [ ] **Step 5: 编写运行时降级冒烟脚本**

```js
// 场景 A：Redis 不可用，/api/dashboard/stats 仍返回 200
// 场景 B：MinIO 不可用，/api/items/local-detect 返回 503 且消息明确
```

- [ ] **Step 6: 运行降级冒烟脚本**

Run: `node server/scripts/smoke/runtime-degradation.mjs`  
Expected:

- Redis 关闭后，看板接口仍可返回 JSON
- MinIO 关闭后，本地识别接口返回明确错误，不出现 500 栈报错

- [ ] **Step 7: Commit**

```bash
git add server/src/config/redis.ts server/src/config/minio.ts server/src/controllers/cameraController.ts server/src/controllers/dashboardController.ts server/src/controllers/itemController.ts server/scripts/smoke/runtime-degradation.mjs
git commit -m "fix(server): harden redis and minio degradation paths"
```

---

### Task 5: 修复 CI，使构建验证真的覆盖前后端

**Files:**

- Modify: `.github/workflows/ci.yml`
- Modify: `package.json`
- Verify: `client/package.json`
- Verify: `server/package.json`

- [ ] **Step 1: 把 CI 安装步骤拆成根、前端、后端三段**

```yml
- name: Install root dependencies
  run: npm ci

- name: Install server dependencies
  run: npm ci --prefix server

- name: Install client dependencies
  run: npm ci --prefix client
```

- [ ] **Step 2: 把构建步骤拆成 server/client 两段**

```yml
- name: Build server
  run: npm run build --prefix server

- name: Build client
  run: npm run build --prefix client
```

- [ ] **Step 3: 在根脚本中保留统一入口，便于本地与 CI 一致**

```json
{
  "scripts": {
    "build": "npm run build --prefix server && npm run build --prefix client",
    "ci:install": "npm ci && npm ci --prefix server && npm ci --prefix client"
  }
}
```

- [ ] **Step 4: 本地先手动跑一遍构建命令**

Run:

- `npm ci`
- `npm ci --prefix server`
- `npm ci --prefix client`
- `npm run build --prefix server`
- `npm run build --prefix client`

Expected: 前后端都能独立构建成功

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml package.json
git commit -m "build(ci): install and build client and server explicitly"
```

---

### Task 6: 把 README 收敛到真实能力和真实启动方式

**Files:**

- Modify: `README.md`
- Verify: `docker-compose.yml`
- Verify: `docker/Dockerfile.client`
- Verify: `server/src/index.ts`
- Verify: `client/src/pages/Cameras.tsx`

- [ ] **Step 1: 删除或改写不真实的 Swagger 说明**

```md
## API 文档

当前仓库未集成 Swagger/OpenAPI 页面。
可用接口以前端调用的 `/api/auth`、`/api/cameras`、`/api/items`、`/api/dashboard` 为准。
```

- [ ] **Step 2: 调整“AI 识别”描述，避免超过现状**

```md
- 当前版本支持浏览器本地摄像头截图并手动记录手机最后位置
- 真实目标检测模型与网络摄像头识别闭环仍在后续计划中
```

- [ ] **Step 3: 说明客户端容器当前使用 `serve`，不是 Nginx**

```md
- `docker/Dockerfile.client` 当前基于 `serve -s dist -l 80` 提供静态页面
- `docker/nginx/default.conf` 暂未接入当前运行链路
```

- [ ] **Step 4: 校正启动说明与默认账号说明**

```md
本地启动顺序：

1. `docker-compose up -d postgres redis minio`
2. `npm ci`
3. `npm ci --prefix server`
4. `npm ci --prefix client`
5. `npm run dev`
```

- [ ] **Step 5: 手动核对 README 中每个命令和端口**

Run:

- `type README.md`
- `type docker-compose.yml`
- `type docker\\Dockerfile.client`

Expected: README 中提到的端口、服务、命令都能在代码里找到对应实现

- [ ] **Step 6: Commit**

```bash
git add README.md
git commit -m "docs: align readme with actual runtime behavior"
```

---

## Final Verification Checklist

- [ ] `npm ci`
- [ ] `npm ci --prefix server`
- [ ] `npm ci --prefix client`
- [ ] `npm run build --prefix server`
- [ ] `npm run build --prefix client`
- [ ] `node server/scripts/smoke/permissions-smoke.mjs`
- [ ] `node server/scripts/smoke/runtime-degradation.mjs`
- [ ] 手动登录管理员账号，确认用户权限页、摄像头页、记录页链路正常
- [ ] 手动登录普通用户账号，确认读取结果受权限控制
- [ ] 复读 `README.md`，确认无 Swagger、Nginx、完整 AI 能力等误导性表述

---

## Suggested Execution Order

1. Task 1
2. Task 2
3. Task 3
4. Task 4
5. Task 5
6. Task 6

原因：

- 先把权限口径定住，再修事务，否则后面的验证没有可信基础。
- 再修 Redis/MinIO 降级，否则运行环境不稳定。
- 最后修 CI 和 README，把“能做”和“怎么说”统一起来。

---

## Deferred Follow-Ups

以下事项明确不属于本轮，但应在第二轮继续：

- 把“本地手机识别”改名为“本地登记最后位置”，或接入真实检测服务
- 建立网络摄像头真实接入与心跳上报闭环
- 清理记录删除后的对象存储残留文件
- 给关键控制器补自动化测试，而不是只靠冒烟脚本
