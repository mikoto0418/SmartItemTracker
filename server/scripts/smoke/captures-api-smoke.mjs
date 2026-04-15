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

const createCamera = async (token) => {
  const { response, body } = await authRequest("/cameras", token, {
    method: "POST",
    body: JSON.stringify({
      name: `capture-smoke-camera-${timestamp}`,
      rtsp_url: `rtsp://127.0.0.1:8554/capture-smoke-${timestamp}`,
      location: "capture smoke",
      location_desc: "capture smoke camera",
    }),
  });

  expect(response.ok, `创建测试摄像头失败: ${body?.error || response.status}`);
  return body.data;
};

const main = async () => {
  console.log(`[captures-api-smoke] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");
  const camera = await createCamera(token);

  const createCapture = await authRequest(`/cameras/${camera.id}/captures`, token, {
    method: "POST",
    body: JSON.stringify({
      image_path: `https://example.com/capture-smoke-${timestamp}.jpg`,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  if (createCapture.response.status === 404) {
    throw new Error("当前版本尚未支持截图记录接口");
  }

  expect(
    createCapture.response.status === 201,
    `创建截图记录失败: ${createCapture.response.status} ${createCapture.body?.error || ""}`,
  );

  const captureId = createCapture.body?.data?.id;
  expect(captureId, "创建截图记录成功但缺少 capture id");

  const listCaptures = await authRequest("/captures?page=1&pageSize=20", token);
  expect(
    listCaptures.response.ok,
    `获取截图记录失败: ${listCaptures.response.status} ${listCaptures.body?.error || ""}`,
  );
  expect(
    Array.isArray(listCaptures.body?.data?.data) || Array.isArray(listCaptures.body?.data),
    "截图记录列表返回结构不正确",
  );

  const records = Array.isArray(listCaptures.body?.data?.data)
    ? listCaptures.body.data.data
    : listCaptures.body.data;
  expect(
    records.some((record) => record.id === captureId),
    "截图记录列表中未找到刚创建的数据",
  );

  const deleteCapture = await authRequest(`/captures/${captureId}`, token, {
    method: "DELETE",
  });
  expect(
    deleteCapture.response.ok,
    `删除截图记录失败: ${deleteCapture.response.status} ${deleteCapture.body?.error || ""}`,
  );

  const cameraCaptures = await authRequest(`/cameras/${camera.id}/captures?page=1&pageSize=20`, token);
  expect(
    cameraCaptures.response.ok,
    `获取摄像头截图记录失败: ${cameraCaptures.response.status} ${cameraCaptures.body?.error || ""}`,
  );

  const perCameraRecords = Array.isArray(cameraCaptures.body?.data?.data)
    ? cameraCaptures.body.data.data
    : cameraCaptures.body.data;
  expect(
    !perCameraRecords.some((record) => record.id === captureId),
    "删除后摄像头截图记录中仍然存在该数据",
  );

  console.log("[captures-api-smoke] PASS");
};

main().catch((error) => {
  console.error("[captures-api-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
