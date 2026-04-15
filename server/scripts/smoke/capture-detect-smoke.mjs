const BASE_URL = process.env.SMART_TRACKER_BASE_URL || "http://localhost:5000/api";
const OVERRIDE_DETECT_IMAGE_URL = process.env.SMART_TRACKER_DETECT_IMAGE_URL;

const SAMPLE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9sotxKkAAAAASUVORK5CYII=";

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

const createCapture = async (token) => {
  const { response, body } = await authRequest("/captures/local-browser", token, {
    method: "POST",
    body: JSON.stringify({
      image_path: OVERRIDE_DETECT_IMAGE_URL || SAMPLE_DATA_URL,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  expect(response.status === 201, `创建截图失败: ${body?.error || response.status}`);
  return body.data;
};

const main = async () => {
  console.log(`[capture-detect-smoke] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");
  const capture = await createCapture(token);

  const detectResult = await authRequest(`/captures/${capture.id}/detect`, token, {
    method: "POST",
  });

  if (detectResult.response.status === 404) {
    throw new Error("当前版本尚未支持截图自动识别接口");
  }

  expect(
    detectResult.response.ok,
    `截图自动识别失败: ${detectResult.response.status} ${detectResult.body?.error || ""}`,
  );

  expect(detectResult.body?.data, "自动识别接口返回缺少 data");

  if (detectResult.body.data.detected === false) {
    throw new Error(
      OVERRIDE_DETECT_IMAGE_URL
        ? "自动识别接口已存在，但提供的测试图片里未检测到目标"
        : "自动识别接口已存在，但默认样例图只适合 mock 模式。真 YOLO 模式请设置 SMART_TRACKER_DETECT_IMAGE_URL 为一张包含手机的图片地址后再运行。",
    );
  }

  const recordId = detectResult.body?.data?.record?.id;
  expect(recordId, "自动识别成功但没有生成识别记录");

  const records = await authRequest("/items?page=1&pageSize=20", token);
  expect(records.response.ok, `获取识别记录失败: ${records.body?.error || records.response.status}`);

  const rows = records.body?.data?.data || [];
  const matched = rows.find((item) => item.id === recordId);
  expect(matched, "识别记录列表中未找到自动识别生成的记录");
  expect(matched.source_capture_id === capture.id, "自动识别生成的记录未关联截图");

  console.log("[capture-detect-smoke] PASS");
};

main().catch((error) => {
  console.error("[capture-detect-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
