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
  expect(body?.data?.token, `账号 ${username} 登录响应缺少 token`);

  return body.data;
};

const createCamera = async (token, suffix) => {
  const { response, body } = await authRequest("/cameras", token, {
    method: "POST",
    body: JSON.stringify({
      name: `smoke-camera-${timestamp}-${suffix}`,
      rtsp_url: `rtsp://127.0.0.1:8554/${suffix}`,
      location: `smoke-location-${suffix}`,
      location_desc: `smoke location ${suffix}`,
    }),
  });

  expect(response.ok, `创建摄像头失败: ${body?.error || response.status}`);
  return body.data;
};

const getUsers = async (token) => {
  const { response, body } = await authRequest("/auth/users?page=1&pageSize=50", token);
  expect(response.ok, `获取用户失败: ${body?.error || response.status}`);
  return body.data.data;
};

const getItemTypes = async (token) => {
  const { response, body } = await authRequest("/items/types", token);
  expect(response.ok, `获取物品类型失败: ${body?.error || response.status}`);
  return body.data;
};

const createItemRecord = async (token, payload) => {
  const { response, body } = await authRequest("/items", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  expect(response.ok, `创建识别记录失败: ${body?.error || response.status}`);
  return body.data;
};

const updatePermissions = async (token, userId, permissions) => {
  const { response, body } = await authRequest(`/dashboard/users/${userId}/permissions`, token, {
    method: "PUT",
    body: JSON.stringify({ permissions }),
  });

  expect(response.ok, `更新权限失败: ${body?.error || response.status}`);
};

const getCameraList = async (token) => {
  const { response, body } = await authRequest("/cameras?page=1&pageSize=100", token);
  expect(response.ok, `获取摄像头列表失败: ${body?.error || response.status}`);
  return body.data;
};

const getRecordList = async (token) => {
  const { response, body } = await authRequest("/items?page=1&pageSize=100", token);
  expect(response.ok, `获取识别记录列表失败: ${body?.error || response.status}`);
  return body.data;
};

const main = async () => {
  console.log(`[permissions-smoke] base url: ${BASE_URL}`);

  const admin = await login("admin", "admin123");
  const user = await login("user", "user123");

  const users = await getUsers(admin.token);
  const normalUser = users.find((item) => item.username === "user");
  expect(normalUser?.id, "未找到普通用户 user");

  const [cameraA, cameraB] = await Promise.all([
    createCamera(admin.token, "a"),
    createCamera(admin.token, "b"),
  ]);

  const itemTypes = await getItemTypes(admin.token);
  const mobileType = itemTypes.find((item) => item.name === "手机") || itemTypes[0];
  expect(mobileType?.id, "未找到可用物品类型");

  await createItemRecord(admin.token, {
    camera_id: cameraA.id,
    item_type_id: mobileType.id,
    item_name: `smoke-item-${timestamp}-a`,
    location_desc: "permission smoke A",
    confidence: 0.91,
  });

  await createItemRecord(admin.token, {
    camera_id: cameraB.id,
    item_type_id: mobileType.id,
    item_name: `smoke-item-${timestamp}-b`,
    location_desc: "permission smoke B",
    confidence: 0.92,
  });

  await updatePermissions(admin.token, normalUser.id, []);

  const noPermissionCameras = await getCameraList(user.token);
  const noPermissionRecords = await getRecordList(user.token);

  expect(
    noPermissionCameras.total === 0,
    `普通用户未授权时不应看到摄像头，实际 total=${noPermissionCameras.total}`,
  );
  expect(
    noPermissionRecords.total === 0,
    `普通用户未授权时不应看到记录，实际 total=${noPermissionRecords.total}`,
  );

  await updatePermissions(admin.token, normalUser.id, [
    {
      camera_id: cameraA.id,
      can_view: true,
      can_control: false,
    },
  ]);

  const onePermissionCameras = await getCameraList(user.token);
  const onePermissionRecords = await getRecordList(user.token);

  expect(
    onePermissionCameras.total === 1,
    `普通用户授权 1 个摄像头后应只看到 1 个，实际 total=${onePermissionCameras.total}`,
  );
  expect(
    onePermissionCameras.data[0]?.id === cameraA.id,
    "普通用户看到的摄像头不是被授权的摄像头",
  );
  expect(
    onePermissionRecords.total === 1,
    `普通用户授权 1 个摄像头后应只看到 1 条记录，实际 total=${onePermissionRecords.total}`,
  );
  expect(
    onePermissionRecords.data[0]?.camera_id === cameraA.id,
    "普通用户看到的记录不属于被授权的摄像头",
  );

  console.log("[permissions-smoke] PASS");
};

main().catch((error) => {
  console.error("[permissions-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
