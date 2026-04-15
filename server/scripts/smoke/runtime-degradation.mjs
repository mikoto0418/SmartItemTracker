const BASE_URL = process.env.SMART_TRACKER_BASE_URL || "http://localhost:5000/api";

const SMALL_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9p6r30sAAAAASUVORK5CYII=";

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

const authRequest = async (path, token, options = {}) => {
  return request(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
};

const login = async (username, password) => {
  const { response, body } = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

  expect(response.ok, `账号 ${username} 登录失败: ${body?.error || response.status}`);
  return body.data.token;
};

const main = async () => {
  console.log(`[runtime-degradation] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");

  const dashboardResult = await authRequest("/dashboard/stats", token);
  expect(
    dashboardResult.response.ok,
    `Redis 降级失败，/dashboard/stats 未返回 200: ${dashboardResult.response.status} ${dashboardResult.body?.error || ""}`,
  );

  const localDetectResult = await authRequest("/items/local-detect", token, {
    method: "POST",
    body: JSON.stringify({
      item_name: "手机",
      location_desc: "runtime degradation smoke",
      image_path: SMALL_PNG_DATA_URL,
      confidence: 0.92,
    }),
  });

  expect(
    localDetectResult.response.status === 503,
    `MinIO 降级失败，/items/local-detect 应返回 503，实际 ${localDetectResult.response.status}`,
  );
  expect(
    typeof localDetectResult.body?.error === "string" &&
      localDetectResult.body.error.length > 0,
    "MinIO 降级失败，/items/local-detect 缺少明确错误信息",
  );

  console.log("[runtime-degradation] PASS");
};

main().catch((error) => {
  console.error("[runtime-degradation] FAIL");
  console.error(error);
  process.exit(1);
});
