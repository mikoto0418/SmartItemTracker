const BASE_URL = process.env.SMART_TRACKER_BASE_URL || "http://localhost:5000/api";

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

const login = async () => {
  const { response, body } = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "admin", password: "admin123" }),
  });

  expect(response.ok, `管理员登录失败: ${body?.error || response.status}`);
  return body.data.token;
};

const createCapture = async (token) => {
  const { response, body } = await authRequest("/captures/local-browser", token, {
    method: "POST",
    body: JSON.stringify({
      image_path: SAMPLE_DATA_URL,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  expect(response.status === 201, `创建截图失败: ${body?.error || response.status}`);
  return body.data;
};

const detectCapture = async (token, captureId) => {
  const { response, body } = await authRequest(`/captures/${captureId}/detect`, token, {
    method: "POST",
  });

  expect(response.ok, `自动识别失败: ${body?.error || response.status}`);
  expect(body?.data?.record?.id, "自动识别成功但未生成识别记录");
  return body.data;
};

const main = async () => {
  console.log(`[capture-detect-dedup-smoke] base url: ${BASE_URL}`);

  const token = await login();

  const firstCapture = await createCapture(token);
  const firstDetect = await detectCapture(token, firstCapture.id);

  const secondCapture = await createCapture(token);
  const secondDetect = await detectCapture(token, secondCapture.id);

  expect(
    secondDetect.deduplicated === true,
    "当前版本仍然会为连续相似截图重复创建识别记录，没有触发去重",
  );
  expect(
    secondDetect.record.id === firstDetect.record.id,
    "去重后应复用第一条识别记录，但当前返回了不同记录",
  );

  console.log("[capture-detect-dedup-smoke] PASS");
};

main().catch((error) => {
  console.error("[capture-detect-dedup-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
