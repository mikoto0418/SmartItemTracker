# Global Auto Detect Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为系统增加“全局自动识别规则”配置层，让自动识别只在启用规则白名单中选择目标，并继续映射到现有物品类型落库。

**Architecture:** 新增独立的 `auto_detect_rules` 数据表与 CRUD 接口，保持现有 `item_types` 作为业务类型层。自动识别时不再读取全部 `item_types`，而是读取启用规则并把规则提示词拼接到多模态提示中，命中后再映射回 `item_type_id`。

**Tech Stack:** TypeScript, Express 4, PostgreSQL 15, React 18, Ant Design

---

## File Map

- Create: `server/src/controllers/autoDetectRuleController.ts`
- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/config/seed.ts`
- Modify: `server/src/routes/item.ts`
- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/services/multimodalClient.ts`
- Create: `client/src/components/AutoDetectRulesPanel.tsx`
- Modify: `client/src/pages/Settings.tsx`
- Modify: `client/src/services/api.ts`
- Create: `server/scripts/smoke/auto-detect-rules-smoke.mjs`

---

### Task 1: 增加自动识别规则表结构

**Files:**

- Modify: `server/src/config/migrate.ts`
- Modify: `server/src/config/seed.ts`

- [ ] **Step 1: 先写失败验证**

目标：

- 规则表不存在时，后续规则查询接口无法工作
- 迁移后应能成功创建规则表

Run:

- `npm run build --prefix server`

- [ ] **Step 2: 在迁移里增加规则表**

```ts
await query(`
    CREATE TABLE IF NOT EXISTS auto_detect_rules (
      id SERIAL PRIMARY KEY,
      item_type_id INTEGER NOT NULL REFERENCES item_types(id) ON DELETE CASCADE,
      display_name VARCHAR(100) NOT NULL,
      prompt_hint TEXT,
      exclude_hint TEXT,
      enabled BOOLEAN DEFAULT true,
      confidence_threshold DECIMAL(4,2) DEFAULT 0.70,
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

await query(`
    CREATE INDEX IF NOT EXISTS idx_auto_detect_rules_enabled
      ON auto_detect_rules(enabled);
    CREATE INDEX IF NOT EXISTS idx_auto_detect_rules_item_type_id
      ON auto_detect_rules(item_type_id);
  `);
```

- [ ] **Step 3: 给 seed 增加一个默认“手机”规则**

```ts
const phoneType = await query(
  `SELECT id FROM item_types WHERE name = $1 LIMIT 1`,
  ["手机"],
);

if (phoneType.rows.length > 0) {
  await query(
    `INSERT INTO auto_detect_rules (
         item_type_id, display_name, prompt_hint, exclude_hint, enabled, confidence_threshold, sort_order
       )
       VALUES ($1, $2, $3, $4, true, $5, $6)
       ON CONFLICT DO NOTHING`,
    [
      phoneType.rows[0].id,
      "手机",
      "只识别画面中清晰可见的手机、智能手机或手机背面",
      "不要把手机壳图案、手机包装盒、纯手机图片海报识别成手机",
      0.7,
      10,
    ],
  );
}
```

- [ ] **Step 4: 重新构建验证迁移代码**

Run:

- `npm run build --prefix server`

Expected:

- `tsc` 通过

---

### Task 2: 实现规则 CRUD 后端接口

**Files:**

- Create: `server/src/controllers/autoDetectRuleController.ts`
- Modify: `server/src/routes/item.ts`

- [ ] **Step 1: 写最小失败验证**

目标：

- `GET /api/items/auto-detect-rules` 当前不存在
- 新增接口后应返回规则列表

- [ ] **Step 2: 新建规则控制器**

```ts
import { Response } from "express";
import { query } from "../config/database";
import { AuthRequest } from "../middleware/auth";

export const getAutoDetectRules = async (req: AuthRequest, res: Response) => {
  const result = await query(
    `SELECT adr.*, it.name AS item_type_name, it.color AS item_type_color, it.icon AS item_type_icon
       FROM auto_detect_rules adr
       JOIN item_types it ON adr.item_type_id = it.id
      ORDER BY adr.sort_order ASC, adr.id ASC`,
  );

  res.json({ success: true, data: result.rows });
};
```

- [ ] **Step 3: 实现新增规则**

```ts
export const createAutoDetectRule = async (req: AuthRequest, res: Response) => {
  const {
    item_type_id,
    display_name,
    prompt_hint,
    exclude_hint,
    enabled = true,
    confidence_threshold = 0.7,
    sort_order = 0,
  } = req.body;

  if (!item_type_id || !display_name) {
    return res
      .status(400)
      .json({ success: false, error: "Missing required fields" });
  }

  const result = await query(
    `INSERT INTO auto_detect_rules (
       item_type_id, display_name, prompt_hint, exclude_hint, enabled, confidence_threshold, sort_order
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      item_type_id,
      display_name,
      prompt_hint,
      exclude_hint,
      enabled,
      confidence_threshold,
      sort_order,
    ],
  );

  res.status(201).json({ success: true, data: result.rows[0] });
};
```

- [ ] **Step 4: 实现更新与删除**

```ts
export const updateAutoDetectRule = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const {
    item_type_id,
    display_name,
    prompt_hint,
    exclude_hint,
    enabled,
    confidence_threshold,
    sort_order,
  } = req.body;

  const result = await query(
    `UPDATE auto_detect_rules
        SET item_type_id = $1,
            display_name = $2,
            prompt_hint = $3,
            exclude_hint = $4,
            enabled = $5,
            confidence_threshold = $6,
            sort_order = $7,
            updated_at = CURRENT_TIMESTAMP
      WHERE id = $8
    RETURNING *`,
    [
      item_type_id,
      display_name,
      prompt_hint,
      exclude_hint,
      enabled,
      confidence_threshold,
      sort_order,
      id,
    ],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, error: "Rule not found" });
  }

  res.json({ success: true, data: result.rows[0] });
};

export const deleteAutoDetectRule = async (req: AuthRequest, res: Response) => {
  const result = await query(
    `DELETE FROM auto_detect_rules WHERE id = $1 RETURNING id`,
    [req.params.id],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, error: "Rule not found" });
  }

  res.json({ success: true, message: "Rule deleted" });
};
```

- [ ] **Step 5: 接入路由**

```ts
router.get("/auto-detect-rules", getAutoDetectRules);
router.post("/auto-detect-rules", createAutoDetectRule);
router.put("/auto-detect-rules/:id", updateAutoDetectRule);
router.delete("/auto-detect-rules/:id", deleteAutoDetectRule);
```

- [ ] **Step 6: 构建验证**

Run:

- `npm run build --prefix server`

Expected:

- 后端构建通过

---

### Task 3: 让自动识别读取规则而不是全部物品类型

**Files:**

- Modify: `server/src/controllers/captureController.ts`
- Modify: `server/src/services/multimodalClient.ts`

- [ ] **Step 1: 写失败验证**

目标：

- 没有启用规则时，自动识别返回明确错误
- 启用规则存在时，只允许命中这些规则

- [ ] **Step 2: 在控制器里增加规则查询**

```ts
const getEnabledAutoDetectRules = async () => {
  const result = await query(
    `SELECT adr.*, it.name AS item_type_name, it.icon AS item_type_icon, it.color AS item_type_color
       FROM auto_detect_rules adr
       JOIN item_types it ON adr.item_type_id = it.id
      WHERE adr.enabled = true
      ORDER BY adr.sort_order ASC, adr.id ASC`,
  );

  return result.rows;
};
```

- [ ] **Step 3: 多模态识别时改为传规则**

```ts
const enabledRules = await getEnabledAutoDetectRules();
if (enabledRules.length === 0) {
  return res.status(400).json({
    success: false,
    error: "No enabled auto detect rules configured",
  });
}

const analysis = await recognizeImageWithMultimodal({
  imageUrl,
  candidateItemTypes: enabledRules.map((rule) => ({
    id: rule.id,
    name: rule.display_name,
    icon: rule.item_type_icon,
    color: rule.item_type_color,
    promptHint: rule.prompt_hint,
    excludeHint: rule.exclude_hint,
    confidenceThreshold: Number(rule.confidence_threshold),
    mappedItemTypeId: rule.item_type_id,
    mappedItemTypeName: rule.item_type_name,
  })),
  captureContext: {
    cameraName: capture.camera_name,
    cameraLocation: capture.camera_location,
    cameraLocationDesc: capture.camera_location_desc,
    capturedAt: capture.captured_at,
  },
});
```

- [ ] **Step 4: 命中规则后映射回业务物品类型**

```ts
const matchedRule = enabledRules.find(
  (rule) => rule.display_name === analysis.itemTypeName,
);
if (!matchedRule) {
  return res.json({
    success: true,
    data: {
      detected: false,
      message: "Model returned an unsupported auto detect rule",
    },
  });
}

if (
  normalizeDetectedConfidence(analysis.confidence) <
  Number(matchedRule.confidence_threshold)
) {
  return res.json({
    success: true,
    data: {
      detected: false,
      message: "Confidence below configured threshold",
    },
  });
}
```

- [ ] **Step 5: 让提示词包含规则的正反约束**

```ts
const candidateDescriptions = candidateItemTypes.map((item) => {
  const positive = item.promptHint ? `识别要求：${item.promptHint}` : "";
  const negative = item.excludeHint ? `排除要求：${item.excludeHint}` : "";
  return `- ${item.name}${positive ? `；${positive}` : ""}${negative ? `；${negative}` : ""}`;
});
```

- [ ] **Step 6: 构建验证**

Run:

- `npm run build --prefix server`

Expected:

- 后端构建通过

---

### Task 4: 在设置页加入规则管理面板

**Files:**

- Create: `client/src/components/AutoDetectRulesPanel.tsx`
- Modify: `client/src/pages/Settings.tsx`
- Modify: `client/src/services/api.ts`

- [ ] **Step 1: 扩展前端 API**

```ts
export const itemApi = {
  // ...
  getAutoDetectRules: () => api.get("/items/auto-detect-rules"),
  createAutoDetectRule: (data: any) =>
    api.post("/items/auto-detect-rules", data),
  updateAutoDetectRule: (id: number, data: any) =>
    api.put(`/items/auto-detect-rules/${id}`, data),
  deleteAutoDetectRule: (id: number) =>
    api.delete(`/items/auto-detect-rules/${id}`),
};
```

- [ ] **Step 2: 新建独立规则面板组件**

```tsx
const AutoDetectRulesPanel: React.FC<{
  itemTypes: ItemType[];
}> = ({ itemTypes }) => {
  const [rules, setRules] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRule, setEditingRule] = useState<any | null>(null);
  const [form] = Form.useForm();

  const fetchRules = async () => {
    setLoading(true);
    try {
      const res = await itemApi.getAutoDetectRules();
      setRules(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRules();
  }, []);

  return <Card title="自动识别规则">{/* 表格 + 表单弹窗 */}</Card>;
};
```

- [ ] **Step 3: 规则表格字段**

```tsx
columns={[
  { title: "规则名称", dataIndex: "display_name" },
  { title: "物品类型", dataIndex: "item_type_name" },
  {
    title: "启用",
    dataIndex: "enabled",
    render: (value) => <Tag color={value ? "green" : "default"}>{value ? "启用" : "禁用"}</Tag>,
  },
  { title: "阈值", dataIndex: "confidence_threshold" },
  { title: "提示词", dataIndex: "prompt_hint", ellipsis: true },
  { title: "排除词", dataIndex: "exclude_hint", ellipsis: true },
]}
```

- [ ] **Step 4: 表单字段**

```tsx
<Form.Item name="display_name" label="规则名称" rules={[{ required: true }]}>
  <Input placeholder="例如：未佩戴的眼镜" />
</Form.Item>
<Form.Item name="item_type_id" label="对应物品类型" rules={[{ required: true }]}>
  <Select options={itemTypes.map((item) => ({ label: item.name, value: item.id }))} />
</Form.Item>
<Form.Item name="prompt_hint" label="识别要求">
  <Input.TextArea rows={3} placeholder="例如：只识别单独放置的眼镜" />
</Form.Item>
<Form.Item name="exclude_hint" label="排除要求">
  <Input.TextArea rows={3} placeholder="例如：不要识别人脸上佩戴的眼镜" />
</Form.Item>
<Form.Item name="confidence_threshold" label="置信度阈值" initialValue={0.7}>
  <InputNumber min={0} max={1} step={0.05} style={{ width: "100%" }} />
</Form.Item>
<Form.Item name="enabled" label="启用" valuePropName="checked" initialValue={true}>
  <Switch />
</Form.Item>
```

- [ ] **Step 5: 在设置页插入新面板**

```tsx
<AutoDetectRulesPanel itemTypes={itemTypes} />
```

- [ ] **Step 6: 构建验证**

Run:

- `npm run build --prefix client`

Expected:

- 前端构建通过

---

### Task 5: 真实联调与回归验证

**Files:**

- Create: `server/scripts/smoke/auto-detect-rules-smoke.mjs`

- [ ] **Step 1: 新增规则级烟雾脚本**

```js
// 场景：
// 1. 创建一个“钥匙”规则并启用
// 2. 关闭“手机”规则
// 3. 对含手机截图执行自动识别
// 4. 验证不会识别成手机
// 5. 恢复“手机”规则后再执行，验证可识别
```

- [ ] **Step 2: 跑后端构建**

Run:

- `npm run build --prefix server`

- [ ] **Step 3: 跑前端构建**

Run:

- `npm run build --prefix client`

- [ ] **Step 4: 跑现有多模态烟雾脚本**

Run:

- `node server/scripts/smoke/multimodal-detect-smoke.mjs`

Expected:

- 自动识别仍可成功

- [ ] **Step 5: 跑规则烟雾脚本**

Run:

- `node server/scripts/smoke/auto-detect-rules-smoke.mjs`

Expected:

- 自动识别只在启用规则内工作
