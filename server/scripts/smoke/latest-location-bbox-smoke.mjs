const BASE_URL = process.env.SMART_TRACKER_BASE_URL || "http://localhost:5000/api";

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

const main = async () => {
  console.log(`[latest-location-bbox-smoke] base url: ${BASE_URL}`);

  const token = await login();

  const types = await authRequest("/items/types", token);
  expect(types.response.ok, `获取物品类型失败: ${types.body?.error || types.response.status}`);
  const phoneType = (types.body.data || []).find((item) => item.name === "手机") || types.body.data[0];
  expect(phoneType?.id, "未找到可用物品类型");

  const cameras = await authRequest("/cameras?page=1&pageSize=20", token);
  expect(cameras.response.ok, `获取摄像头失败: ${cameras.body?.error || cameras.response.status}`);
  const camera = cameras.body?.data?.data?.[0];
  expect(camera?.id, "未找到可用摄像头");

  const create = await authRequest("/items", token, {
    method: "POST",
    body: JSON.stringify({
      camera_id: camera.id,
      item_type_id: phoneType.id,
      item_name: "bbox-smoke-phone",
      location_desc: "bbox smoke location",
      confidence: 0.93,
      bbox_x: 12,
      bbox_y: 34,
      bbox_width: 120,
      bbox_height: 220,
    }),
  });

  expect(create.response.status === 201, `创建识别记录失败: ${create.body?.error || create.response.status}`);

  const latest = await authRequest("/items/latest-location?item_type_name=手机&item_name=bbox-smoke-phone", token);
  expect(latest.response.ok, `获取最后位置失败: ${latest.body?.error || latest.response.status}`);
  expect(latest.body?.data, "最后位置接口未返回数据");
  expect(
    latest.body.data.bbox_x === 12 &&
      latest.body.data.bbox_y === 34 &&
      latest.body.data.bbox_width === 120 &&
      latest.body.data.bbox_height === 220,
    "当前版本 latest-location 还没有返回检测框字段",
  );

  console.log("[latest-location-bbox-smoke] PASS");
};

main().catch((error) => {
  console.error("[latest-location-bbox-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
