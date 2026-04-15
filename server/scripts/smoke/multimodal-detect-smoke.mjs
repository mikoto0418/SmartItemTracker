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

const login = async (username, password) => {
  const { response, body } = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

  expect(response.ok, `账号 ${username} 登录失败: ${body?.error || response.status}`);
  return body.data.token;
};

const listCaptures = async (token) => {
  const captureList = await authRequest("/captures?page=1&pageSize=50", token);

  expect(
    captureList.response.ok,
    `获取截图记录失败: ${captureList.body?.error || captureList.response.status}`,
  );

  return captureList.body?.data?.data || [];
};

const getCaptureSize = async (capture) => {
  const imageUrl = capture.image_path || capture.thumbnail_path;
  if (!imageUrl) {
    return 0;
  }

  const response = await fetch(imageUrl);
  const buffer = Buffer.from(await response.arrayBuffer());

  return buffer.length;
};

const createCaptureFromExistingImage = async (token, imagePath) => {
  const { response, body } = await authRequest("/captures/local-browser", token, {
    method: "POST",
    body: JSON.stringify({
      image_path: imagePath,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  expect(response.status === 201, `创建补充截图失败: ${body?.error || response.status}`);
  return body.data;
};

const main = async () => {
  console.log(`[multimodal-detect-smoke] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");
  const rows = await listCaptures(token);
  const unlinkedCaptures = rows.filter((item) => !item.item_record_id);
  const validCandidates = [];

  for (const capture of unlinkedCaptures) {
    const bytes = await getCaptureSize(capture);
    if (bytes > 1024) {
      validCandidates.push({ capture, bytes });
    }
  }

  let targetCapture = validCandidates.sort((left, right) => right.bytes - left.bytes)[0]?.capture;

  if (!targetCapture) {
    const linkedOrUnlinkedValidSource = [];

    for (const capture of rows) {
      const bytes = await getCaptureSize(capture);
      if (bytes > 1024 && (capture.image_path || capture.thumbnail_path)) {
        linkedOrUnlinkedValidSource.push({ capture, bytes });
      }
    }

    const sourceCapture = linkedOrUnlinkedValidSource.sort((left, right) => right.bytes - left.bytes)[0]?.capture;

    expect(sourceCapture, "没有找到可用于验证的真实截图，请先在前端保存一张包含目标物品的截图");

    targetCapture = await createCaptureFromExistingImage(
      token,
      sourceCapture.image_path || sourceCapture.thumbnail_path,
    );
  }

  const detectResult = await authRequest(`/captures/${targetCapture.id}/detect`, token, {
    method: "POST",
  });

  if (detectResult.response.status === 409) {
    const refreshedRows = await listCaptures(token);
    const refreshedCapture = refreshedRows.find((item) => item.id === targetCapture.id);

    expect(refreshedCapture?.item_record_id, "截图已转识别，但列表里没有 item_record_id");
    console.log("[multimodal-detect-smoke] PASS");
    return;
  }

  expect(
    detectResult.response.ok,
    `多模态自动识别失败: ${detectResult.response.status} ${detectResult.body?.error || ""}`,
  );

  if (detectResult.body?.data?.detected === false) {
    throw new Error(
      `多模态接口已通，但当前截图未识别到目标物品：${detectResult.body?.data?.message || ""}`,
    );
  }

  const recordId = detectResult.body?.data?.record?.id;
  expect(recordId, "自动识别成功但没有生成识别记录");
  const isDeduplicated = detectResult.body?.data?.deduplicated === true;

  const records = await authRequest("/items?page=1&pageSize=20", token);
  expect(records.response.ok, `获取识别记录失败: ${records.body?.error || records.response.status}`);

  const matched = (records.body?.data?.data || []).find((item) => item.id === recordId);
  expect(matched, "识别记录列表中未找到自动识别生成的记录");

  const refreshedRows = await listCaptures(token);
  const refreshedCapture = refreshedRows.find((item) => item.id === targetCapture.id);
  expect(refreshedCapture?.item_record_id === recordId, "截图没有正确回链到识别记录");

  if (!isDeduplicated) {
    expect(matched.source_capture_id === targetCapture.id, "识别记录没有正确回链到原始截图");
  }

  console.log("[multimodal-detect-smoke] PASS");
};

main().catch((error) => {
  console.error("[multimodal-detect-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
