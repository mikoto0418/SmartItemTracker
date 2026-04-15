const BASE_URL = process.env.SMART_TRACKER_BASE_URL || "http://localhost:5000/api";
const timestamp = Date.now();

const expect = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const request = async (path, options = {}) => {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let body = null;

  try {
    body = text ? JSON.parse(text) : null;
  } catch (error) {
    throw new Error(`接口 ${path} 返回了非 JSON 内容: ${text}`);
  }

  return { response, body };
};

const authRequest = async (path, token, options = {}) =>
  request(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

const login = async (username, password) => {
  const { response, body } = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

  expect(response.ok, `账号 ${username} 登录失败: ${body?.error || response.status}`);
  return body.data.token;
};

const ensureItemType = async (token) => {
  const listResult = await authRequest("/items/types", token);
  expect(listResult.response.ok, `获取物品类型失败: ${listResult.body?.error || listResult.response.status}`);

  if (Array.isArray(listResult.body?.data) && listResult.body.data.length > 0) {
    return listResult.body.data[0];
  }

  const createResult = await authRequest("/items/types", token, {
    method: "POST",
    body: JSON.stringify({
      name: `smoke-type-${timestamp}`,
      icon: "camera",
      color: "#2563eb",
      description: "smoke type",
    }),
  });

  expect(createResult.response.ok, `创建物品类型失败: ${createResult.body?.error || createResult.response.status}`);
  return createResult.body.data;
};

const createLocalCapture = async (token) => {
  const captureResult = await authRequest("/captures/local-browser", token, {
    method: "POST",
    body: JSON.stringify({
      image_path: `https://example.com/capture-to-record-${timestamp}.jpg`,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  expect(captureResult.response.status === 201, `创建截图失败: ${captureResult.body?.error || captureResult.response.status}`);
  return captureResult.body.data;
};

const main = async () => {
  console.log(`[capture-to-record-smoke] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");
  const itemType = await ensureItemType(token);
  const capture = await createLocalCapture(token);

  const recognizeResult = await authRequest(`/captures/${capture.id}/recognize`, token, {
    method: "POST",
    body: JSON.stringify({
      item_type_id: itemType.id,
      item_name: `capture-linked-item-${timestamp}`,
      location_desc: "capture smoke linked record",
      confidence: 0.88,
    }),
  });

  if (recognizeResult.response.status === 404) {
    throw new Error("当前版本尚未支持截图转识别接口");
  }

  expect(
    recognizeResult.response.status === 201,
    `截图转识别失败: ${recognizeResult.response.status} ${recognizeResult.body?.error || ""}`,
  );

  const recordId = recognizeResult.body?.data?.id;
  expect(recordId, "截图转识别成功但缺少 record id");

  const capturesList = await authRequest("/captures?page=1&pageSize=20", token);
  expect(capturesList.response.ok, `获取截图列表失败: ${capturesList.body?.error || capturesList.response.status}`);

  const captureRows = capturesList.body?.data?.data || [];
  const linkedCapture = captureRows.find((item) => item.id === capture.id);
  expect(linkedCapture, "截图列表中未找到刚创建的截图");
  expect(linkedCapture.item_record_id === recordId, "截图记录未正确关联识别记录");

  const recordsList = await authRequest("/items?page=1&pageSize=20", token);
  expect(recordsList.response.ok, `获取识别记录失败: ${recordsList.body?.error || recordsList.response.status}`);

  const recordRows = recordsList.body?.data?.data || [];
  const linkedRecord = recordRows.find((item) => item.id === recordId);
  expect(linkedRecord, "识别记录列表中未找到刚创建的记录");
  expect(linkedRecord.source_capture_id === capture.id, "识别记录未保存来源截图 id");

  console.log("[capture-to-record-smoke] PASS");
};

main().catch((error) => {
  console.error("[capture-to-record-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
