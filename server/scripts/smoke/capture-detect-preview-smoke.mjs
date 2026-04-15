const BASE_URL = process.env.SMART_TRACKER_BASE_URL || "http://127.0.0.1:5000/api";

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
  const result = await authRequest("/captures?page=1&pageSize=50", token);
  expect(result.response.ok, `获取截图列表失败: ${result.body?.error || result.response.status}`);
  return result.body?.data?.data || [];
};

const createTempCapture = async (token, sourceRecord) => {
  const result = await authRequest("/captures/local-browser", token, {
    method: "POST",
    body: JSON.stringify({
      image_path: sourceRecord.image_path || sourceRecord.thumbnail_path,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  expect(result.response.status === 201, `创建测试截图失败: ${result.body?.error || result.response.status}`);
  return result.body?.data;
};

const deleteCapture = async (token, captureId) => {
  const result = await authRequest(`/captures/${captureId}`, token, { method: "DELETE" });
  expect(result.response.ok, `删除测试截图失败: ${result.body?.error || result.response.status}`);
};

const deleteRecord = async (token, recordId) => {
  const result = await authRequest(`/items/${recordId}`, token, { method: "DELETE" });
  expect(result.response.ok, `删除测试识别记录失败: ${result.body?.error || result.response.status}`);
};

const main = async () => {
  console.log(`[capture-detect-preview-smoke] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");
  const allSourceCaptures = (await listCaptures(token)).filter(
    (item) => item.item_record_id && (item.image_path || item.thumbnail_path),
  );
  const sourceCaptures = [
    ...allSourceCaptures.filter((item) => item.linked_item_type_name === "手机"),
    ...allSourceCaptures.filter((item) => item.linked_item_type_name !== "手机"),
  ];
  expect(sourceCaptures.length > 0, "没有找到可用于验证的已识别截图图片");

  let tempCapture = null;
  let preview = null;
  let createdRecordId = null;

  try {
    for (const sourceCapture of sourceCaptures) {
      const promptHint = sourceCapture.linked_item_type_name
        ? `优先识别${sourceCapture.linked_item_type_name}，忽略其他物品`
        : "优先识别画面中的主要真实物品";
      tempCapture = await createTempCapture(token, sourceCapture);
      preview = await authRequest(`/captures/${tempCapture.id}/detect-preview`, token, {
        method: "POST",
        body: JSON.stringify({ prompt_hint: promptHint }),
      });

      expect(
        preview.response.ok,
        `截图识别预览失败: ${preview.body?.error || preview.response.status}`,
      );

      if (preview.body?.data?.matched === true && preview.body?.data?.proposed) {
        break;
      }

      await deleteCapture(token, tempCapture.id);
      tempCapture = null;
      preview = null;
    }

    expect(tempCapture && preview, "识别预览未找到可命中的测试图片");

    const captureAfterPreview = (await listCaptures(token)).find((item) => item.id === tempCapture.id);
    expect(captureAfterPreview, "预览后未找到测试截图");
    expect(!captureAfterPreview.item_record_id, "识别预览阶段不应提前创建识别记录");

    const apply = await authRequest(`/captures/${tempCapture.id}/detect-apply`, token, {
      method: "POST",
      body: JSON.stringify(preview.body.data.proposed),
    });

    expect(
      apply.response.ok,
      `截图识别确认失败: ${apply.body?.error || apply.response.status}`,
    );

    createdRecordId = apply.body?.data?.record?.id;
    expect(createdRecordId, "确认后没有生成识别记录");

    const captureAfterApply = (await listCaptures(token)).find((item) => item.id === tempCapture.id);
    expect(captureAfterApply?.item_record_id === createdRecordId, "确认后截图未正确回链识别记录");

    console.log("[capture-detect-preview-smoke] PASS");
  } finally {
    if (createdRecordId) {
      await deleteRecord(token, createdRecordId);
    }

    if (tempCapture?.id) {
      await deleteCapture(token, tempCapture.id);
    }
  }
};

main().catch((error) => {
  console.error("[capture-detect-preview-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
