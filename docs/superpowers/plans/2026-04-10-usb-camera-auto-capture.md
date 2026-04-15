# USB Camera Auto Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 SmartItemTracker 增加 USB 摄像头实时预览、固定间隔自动截图，以及截图单独入库保存与查看能力。

**Architecture:** 第一版继续沿用浏览器 `getUserMedia()` 接入本机 USB 摄像头，由前端定时抓帧并上传给后端；后端新增 `camera_captures` 数据表和独立截图记录接口，不与现有 `item_records` 混用。前端新增“截图记录”页面，并把摄像头采集 UI 从现有 `Cameras.tsx` 中拆成独立组件，避免页面继续膨胀。

**Tech Stack:** React 18, TypeScript, Ant Design, Vite, Express 4, PostgreSQL 15, MinIO, Axios

---

## File Map

### Backend

- Create: `server/src/controllers/captureController.ts`
  - 负责截图记录的创建、分页查询、按摄像头查询、删除。
- Create: `server/src/routes/capture.ts`
  - 负责 `/api/captures` 路由。
- Modify: `server/src/routes/camera.ts`
  - 增加 `/api/cameras/:id/captures` 上传和按摄像头查询接口。
- Modify: `server/src/config/migrate.ts`
  - 增加 `camera_captures` 表和索引。
- Modify: `server/src/index.ts`
  - 注册 `captureRoutes`。
- Test: `server/scripts/smoke/captures-api-smoke.mjs`
  - 用于验证截图记录接口增删查流程。

### Frontend

- Create: `client/src/components/UsbAutoCapturePanel.tsx`
  - 负责 USB 摄像头选择、预览、截图间隔、自动截图启动与停止。
- Create: `client/src/pages/Captures.tsx`
  - 负责截图记录列表页。
- Modify: `client/src/pages/Cameras.tsx`
  - 接入 `UsbAutoCapturePanel`，保留网络摄像头管理表格。
- Modify: `client/src/services/api.ts`
  - 增加 `captureApi`。
- Modify: `client/src/App.tsx`
  - 注册 `/captures` 页面路由。
- Modify: `client/src/components/Layout.tsx`
  - 增加“截图记录”菜单入口。

### Docs / verification

- Modify: `README.md`
  - 补充“USB 摄像头自动截图”能力说明。

---

## Preconditions

- 当前后端权限与降级链路已修复，可以直接复用。
- 当前系统已有本地摄像头预览的基础代码，可以作为 `UsbAutoCapturePanel` 的起点。
- 第一版默认只有“页面打开时才自动截图”，不做后台常驻采集。

---

### Task 1: 新增截图记录后端模型与接口

**Files:**

- Create: `server/src/controllers/captureController.ts`
- Create: `server/src/routes/capture.ts`
- Modify: `server/src/routes/camera.ts`
- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/index.ts`
- Test: `server/scripts/smoke/captures-api-smoke.mjs`

- [ ] **Step 1: 写失败的后端冒烟脚本**

```js
const createCapture = await authRequest(
  `/cameras/${cameraId}/captures`,
  token,
  {
    method: "POST",
    body: JSON.stringify({
      image_path: SMALL_PNG_DATA_URL,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  },
);

if (createCapture.response.status !== 404) {
  throw new Error(
    `预期当前版本尚未支持 captures，实际返回 ${createCapture.response.status}`,
  );
}
```

- [ ] **Step 2: 运行脚本确认当前确实失败**

Run: `node server/scripts/smoke/captures-api-smoke.mjs`  
Expected: FAIL，且失败点为 `/api/cameras/:id/captures` 或 `/api/captures` 不存在

- [ ] **Step 3: 在迁移文件中新增截图记录表**

```ts
await query(`
  CREATE TABLE IF NOT EXISTS camera_captures (
    id SERIAL PRIMARY KEY,
    camera_id INTEGER REFERENCES cameras(id) ON DELETE CASCADE,
    capture_mode VARCHAR(20) NOT NULL DEFAULT 'interval',
    image_path TEXT NOT NULL,
    thumbnail_path TEXT,
    captured_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
`);

await query(`
  CREATE INDEX IF NOT EXISTS idx_camera_captures_camera_id
    ON camera_captures(camera_id);
  CREATE INDEX IF NOT EXISTS idx_camera_captures_captured_at
    ON camera_captures(captured_at);
`);
```

- [ ] **Step 4: 在控制器中实现截图记录创建接口**

```ts
export const createCameraCapture = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { image_path, capture_mode = "interval", captured_at } = req.body;

  if (!image_path) {
    return res
      .status(400)
      .json({ success: false, error: "Missing image_path" });
  }

  const finalImagePath =
    typeof image_path === "string" && isDataUrl(image_path)
      ? await uploadBase64Image(image_path, "captures/original")
      : image_path;

  const result = await query(
    `INSERT INTO camera_captures (camera_id, capture_mode, image_path, captured_at)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [id, capture_mode, finalImagePath, captured_at || new Date().toISOString()],
  );

  res.status(201).json({ success: true, data: result.rows[0] });
};
```

- [ ] **Step 5: 实现分页列表与删除接口**

```ts
export const getCaptures = async (req: AuthRequest, res: Response) => {
  const { page = 1, pageSize = 20, camera_id } = req.query;
  const offset = (Number(page) - 1) * Number(pageSize);
  const whereClause = camera_id ? "WHERE cc.camera_id = $1" : "";
  const params = camera_id
    ? [camera_id, Number(pageSize), offset]
    : [Number(pageSize), offset];

  const result = await query(
    `SELECT cc.*, c.name AS camera_name
       FROM camera_captures cc
       LEFT JOIN cameras c ON cc.camera_id = c.id
       ${whereClause}
       ORDER BY cc.captured_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  res.json({ success: true, data: result.rows });
};
```

- [ ] **Step 6: 注册路由**

```ts
// server/src/routes/camera.ts
router.post("/:id/captures", createCameraCapture);
router.get("/:id/captures", getCapturesByCamera);

// server/src/routes/capture.ts
router.get("/", getCaptures);
router.delete("/:id", deleteCapture);

// server/src/index.ts
app.use("/api/captures", captureRoutes);
```

- [ ] **Step 7: 运行后端构建**

Run: `npm run build --prefix server`  
Expected: PASS

- [ ] **Step 8: 重新运行截图接口冒烟脚本**

Run: `node server/scripts/smoke/captures-api-smoke.mjs`  
Expected:

- POST `/api/cameras/:id/captures` 返回 201
- GET `/api/captures` 能查到刚创建的记录
- DELETE `/api/captures/:id` 后再次查询时记录消失

- [ ] **Step 9: Commit**

```bash
git add server/src/controllers/captureController.ts server/src/routes/capture.ts server/src/routes/camera.ts server/src/config/migrate.ts server/src/index.ts server/scripts/smoke/captures-api-smoke.mjs
git commit -m "feat(server): add camera capture storage APIs"
```

---

### Task 2: 增加截图记录前端页面与 API 封装

**Files:**

- Create: `client/src/pages/Captures.tsx`
- Modify: `client/src/services/api.ts`
- Modify: `client/src/App.tsx`
- Modify: `client/src/components/Layout.tsx`

- [ ] **Step 1: 先写失败的路由入口验证**

```ts
// 手动验证目标
// 当前访问 /captures 会被重定向到 /
// 修改后应能进入截图记录页面
```

- [ ] **Step 2: 在 API 层增加 captureApi**

```ts
export const captureApi = {
  getCaptures: (params?: any) => api.get("/captures", { params }),
  getCameraCaptures: (cameraId: number, params?: any) =>
    api.get(`/cameras/${cameraId}/captures`, { params }),
  createCameraCapture: (cameraId: number, data: any) =>
    api.post(`/cameras/${cameraId}/captures`, data),
  deleteCapture: (id: number) => api.delete(`/captures/${id}`),
};
```

- [ ] **Step 3: 新增截图记录页**

```tsx
const Captures: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState([]);

  useEffect(() => {
    fetchCaptures();
  }, []);

  const fetchCaptures = async () => {
    setLoading(true);
    try {
      const res = await captureApi.getCaptures({ page: 1, pageSize: 20 });
      setRecords(res.data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Table
      rowKey="id"
      loading={loading}
      dataSource={records}
      columns={columns}
    />
  );
};
```

- [ ] **Step 4: 在路由中注册截图记录页**

```tsx
<Route path="/captures" element={<Captures />} />
```

- [ ] **Step 5: 在侧边菜单中增加入口**

```tsx
{ key: "/captures", icon: <PictureOutlined />, label: "截图记录" }
```

- [ ] **Step 6: 运行前端构建验证**

Run: `npm run build --prefix client`  
Expected: PASS

- [ ] **Step 7: 手动验证路由**

Run:

- `npm run dev`
- 登录后台
- 打开 `/captures`

Expected: 页面能正常进入，菜单高亮正确，不再被重定向到首页

- [ ] **Step 8: Commit**

```bash
git add client/src/pages/Captures.tsx client/src/services/api.ts client/src/App.tsx client/src/components/Layout.tsx
git commit -m "feat(client): add captures page and routes"
```

---

### Task 3: 把 USB 摄像头自动截图面板从 Cameras 页面中拆出来

**Files:**

- Create: `client/src/components/UsbAutoCapturePanel.tsx`
- Modify: `client/src/pages/Cameras.tsx`
- Modify: `client/src/services/api.ts`

- [ ] **Step 1: 先写失败的手动验证用例**

```text
当前版本问题：
1. 没有自动截图间隔设置
2. 没有开始/停止自动截图
3. 不会定时上传截图
```

- [ ] **Step 2: 新建独立组件并迁移现有本地摄像头逻辑**

```tsx
interface UsbAutoCapturePanelProps {
  onCaptured?: () => void;
}

const UsbAutoCapturePanel: React.FC<UsbAutoCapturePanelProps> = ({
  onCaptured,
}) => {
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(false);
  const [captureInterval, setCaptureInterval] = useState(10);
  return <Card title="USB 摄像头自动截图">...</Card>;
};
```

- [ ] **Step 3: 增加固定间隔选项**

```tsx
<Select
  value={captureInterval}
  onChange={setCaptureInterval}
  options={[
    { label: "5 秒", value: 5 },
    { label: "10 秒", value: 10 },
    { label: "30 秒", value: 30 },
    { label: "60 秒", value: 60 },
  ]}
/>
```

- [ ] **Step 4: 增加自动截图定时器逻辑**

```tsx
useEffect(() => {
  if (!autoCaptureEnabled || !isCameraActive) {
    return;
  }

  const timer = window.setInterval(async () => {
    if (uploadingRef.current) return;
    const imageData = captureFrame();
    if (!imageData) return;
    uploadingRef.current = true;
    try {
      await captureApi.createCameraCapture(cameraId, {
        image_path: imageData,
        capture_mode: "interval",
        captured_at: new Date().toISOString(),
      });
      onCaptured?.();
    } finally {
      uploadingRef.current = false;
    }
  }, captureInterval * 1000);

  return () => window.clearInterval(timer);
}, [autoCaptureEnabled, isCameraActive, captureInterval, cameraId, onCaptured]);
```

- [ ] **Step 5: 在 Cameras 页面中接入新组件**

```tsx
<UsbAutoCapturePanel onCaptured={fetchCameras} />
```

- [ ] **Step 6: 运行前端构建**

Run: `npm run build --prefix client`  
Expected: PASS

- [ ] **Step 7: 手动验证 USB 自动截图**

Run:

- 进入“摄像头管理”
- 选择 USB 摄像头
- 选择 5 秒间隔
- 点击开始自动截图

Expected:

- 能看到实时预览
- 5 秒左右自动上传一张截图
- 停止后不再继续上传

- [ ] **Step 8: Commit**

```bash
git add client/src/components/UsbAutoCapturePanel.tsx client/src/pages/Cameras.tsx client/src/services/api.ts
git commit -m "feat(client): add usb camera interval capture panel"
```

---

### Task 4: 打通截图记录展示与联动刷新

**Files:**

- Modify: `client/src/pages/Captures.tsx`
- Modify: `client/src/components/UsbAutoCapturePanel.tsx`
- Modify: `client/src/pages/Cameras.tsx`

- [ ] **Step 1: 先写失败的手动验证场景**

```text
当前目标：
1. 自动截图后，截图记录页能看到新数据
2. 摄像头页能显示最近一次上传状态
3. 删除截图记录后，列表能刷新
```

- [ ] **Step 2: 在截图记录页补筛选和删除**

```tsx
const handleDelete = async (id: number) => {
  await captureApi.deleteCapture(id);
  await fetchCaptures();
};
```

- [ ] **Step 3: 在自动截图面板中显示最近一次上传结果**

```tsx
const [lastCaptureTime, setLastCaptureTime] = useState<string>("");
const [lastUploadStatus, setLastUploadStatus] = useState<
  "idle" | "success" | "error"
>("idle");
```

- [ ] **Step 4: 完成页面联动刷新**

```tsx
await captureApi.createCameraCapture(cameraId, payload);
setLastCaptureTime(new Date().toISOString());
setLastUploadStatus("success");
onCaptured?.();
```

- [ ] **Step 5: 运行前端构建**

Run: `npm run build --prefix client`  
Expected: PASS

- [ ] **Step 6: 手动联调验收**

Expected:

- 自动截图后，刷新截图记录页能看到新增图片
- 删除后列表消失
- 停止自动截图后不再新增

- [ ] **Step 7: Commit**

```bash
git add client/src/pages/Captures.tsx client/src/components/UsbAutoCapturePanel.tsx client/src/pages/Cameras.tsx
git commit -m "feat(client): wire capture status and gallery refresh"
```

---

### Task 5: 文档与收尾验证

**Files:**

- Modify: `README.md`
- Verify: `server/scripts/smoke/captures-api-smoke.mjs`
- Verify: `client/src/components/UsbAutoCapturePanel.tsx`
- Verify: `client/src/pages/Captures.tsx`

- [ ] **Step 1: 在 README 中补“USB 摄像头自动截图”能力说明**

```md
- 支持浏览器接入 USB 摄像头
- 支持固定间隔自动截图
- 截图会保存为独立的截图记录
```

- [ ] **Step 2: 运行后端构建**

Run: `npm run build --prefix server`  
Expected: PASS

- [ ] **Step 3: 运行前端构建**

Run: `npm run build --prefix client`  
Expected: PASS

- [ ] **Step 4: 运行后端截图接口冒烟**

Run: `node server/scripts/smoke/captures-api-smoke.mjs`  
Expected: PASS

- [ ] **Step 5: 手动完整走一遍主路径**

Checklist:

- 登录后台
- 打开摄像头管理
- 选择 USB 摄像头
- 开启自动截图
- 等待一轮自动上传
- 打开截图记录页
- 确认图片可见
- 删除一条截图记录

- [ ] **Step 6: Commit**

```bash
git add README.md
git commit -m "docs: document usb camera auto capture flow"
```

---

## Plan Self-Review

### Spec coverage

- USB 摄像头接入：Task 3
- 固定间隔自动截图：Task 3
- 截图单独入库：Task 1
- 截图记录页面：Task 2 / Task 4
- 错误处理与联动刷新：Task 4 / Task 5

### Placeholder scan

- 已避免使用 TBD / TODO
- 每个任务都给出了明确文件、代码片段和验证命令

### Scope check

- 本计划只覆盖 USB 摄像头自动截图
- 没有把 AI 识别、RTSP、后台常驻采集混入本计划

---

Plan complete and saved to `docs/superpowers/plans/2026-04-10-usb-camera-auto-capture.md`. Two execution options:

1. Subagent-Driven (recommended) - 我分任务派发子代理并逐步复核
2. Inline Execution - 我就在当前会话里按计划直接实现

你选一个就行。对你来说如果想简单一点，直接回我：`2`。
