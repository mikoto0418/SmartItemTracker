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

const listItemTypes = async (token) => {
  const result = await authRequest("/items/types", token);
  expect(result.response.ok, `获取物品类型失败: ${result.body?.error || result.response.status}`);
  return result.body?.data || [];
};

const listRules = async (token) => {
  const result = await authRequest("/items/auto-detect-rules", token);
  expect(result.response.ok, `获取规则失败: ${result.body?.error || result.response.status}`);
  return result.body?.data || [];
};

const createRule = async (token, payload) => {
  const result = await authRequest("/items/auto-detect-rules", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  expect(result.response.ok, `创建规则失败: ${result.body?.error || result.response.status}`);
  return result.body?.data;
};

const deleteRule = async (token, ruleId) => {
  const result = await authRequest(`/items/auto-detect-rules/${ruleId}`, token, {
    method: "DELETE",
  });

  expect(result.response.ok, `删除规则失败: ${result.body?.error || result.response.status}`);
};

const updateRule = async (token, rule) => {
  const result = await authRequest(`/items/auto-detect-rules/${rule.id}`, token, {
    method: "PUT",
    body: JSON.stringify({
      item_type_id: rule.item_type_id,
      display_name: rule.display_name,
      prompt_hint: rule.prompt_hint || "",
      exclude_hint: rule.exclude_hint || "",
      enabled: rule.enabled,
      confidence_threshold: Number(rule.confidence_threshold),
      sort_order: rule.sort_order || 0,
    }),
  });

  expect(result.response.ok, `更新规则失败: ${result.body?.error || result.response.status}`);
  return result.body?.data;
};

const listCaptures = async (token) => {
  const result = await authRequest("/captures?page=1&pageSize=50", token);
  expect(result.response.ok, `获取截图记录失败: ${result.body?.error || result.response.status}`);
  return result.body?.data?.data || [];
};

const getCaptureSize = async (capture) => {
  const imageUrl = capture.image_path || capture.thumbnail_path;
  const response = await fetch(imageUrl);
  const buffer = Buffer.from(await response.arrayBuffer());
  return buffer.length;
};

const duplicateCapture = async (token, imagePath) => {
  const result = await authRequest("/captures/local-browser", token, {
    method: "POST",
    body: JSON.stringify({
      image_path: imagePath,
      capture_mode: "interval",
      captured_at: new Date().toISOString(),
    }),
  });

  expect(result.response.status === 201, `创建测试截图失败: ${result.body?.error || result.response.status}`);
  return result.body?.data;
};

const detectCapture = async (token, captureId) => {
  return authRequest(`/captures/${captureId}/detect`, token, {
    method: "POST",
  });
};

const main = async () => {
  console.log(`[auto-detect-rules-smoke] base url: ${BASE_URL}`);

  const token = await login("admin", "admin123");
  const itemTypes = await listItemTypes(token);
  const phoneType = itemTypes.find((item) => item.name === "手机");
  const keyType = itemTypes.find((item) => item.name === "钥匙");

  expect(phoneType?.id, "未找到手机物品类型");
  expect(keyType?.id, "未找到钥匙物品类型");

  let rules = await listRules(token);
  const tempCandidateType = itemTypes.find(
    (item) => !rules.some((rule) => rule.display_name === item.name),
  );
  let tempRuleId = null;

  if (tempCandidateType) {
    const tempRule = await createRule(token, {
      display_name: tempCandidateType.name,
      prompt_hint: `只识别画面中清晰可见的${tempCandidateType.name}`,
      enabled: false,
      confidence_threshold: 0.7,
      sort_order: 999,
    });

    expect(
      tempRule.item_type_name === tempCandidateType.name,
      "未显式指定归属类别时，规则没有自动绑定同名物品类型",
    );
    tempRuleId = tempRule.id;
  }

  rules = await listRules(token);
  let phoneRule = rules.find((item) => item.item_type_id === phoneType.id && item.display_name === "手机");
  if (!phoneRule) {
    phoneRule = await createRule(token, {
      item_type_id: phoneType.id,
      display_name: "手机",
      prompt_hint: "只识别画面中清晰可见的手机、智能手机或手机背面",
      exclude_hint: "不要把手机壳图案、手机包装盒、海报或纯图片里的手机识别成手机",
      enabled: true,
      confidence_threshold: 0.7,
      sort_order: 10,
    });
  }

  let keyRule = rules.find((item) => item.item_type_id === keyType.id && item.display_name === "钥匙");
  if (!keyRule) {
    keyRule = await createRule(token, {
      item_type_id: keyType.id,
      display_name: "钥匙",
      prompt_hint: "只识别画面中清晰可见、独立存在的钥匙或钥匙串",
      exclude_hint: "不要把钥匙图案、钥匙扣装饰、包装盒图案识别成钥匙",
      enabled: true,
      confidence_threshold: 0.7,
      sort_order: 20,
    });
  }

  const captures = await listCaptures(token);
  const validCapture = [];
  for (const capture of captures) {
    const bytes = await getCaptureSize(capture);
    if (bytes > 1024) {
      validCapture.push({ capture, bytes });
    }
  }

  const sourceCapture = validCapture.sort((left, right) => right.bytes - left.bytes)[0]?.capture;
  expect(sourceCapture, "未找到可用于验证的真实截图");

  const originalPhoneEnabled = Boolean(phoneRule.enabled);
  const originalKeyEnabled = Boolean(keyRule.enabled);

  try {
    phoneRule.enabled = false;
    await updateRule(token, phoneRule);

    keyRule.enabled = true;
    await updateRule(token, keyRule);

    const keyOnlyCapture = await duplicateCapture(
      token,
      sourceCapture.image_path || sourceCapture.thumbnail_path,
    );
    const keyOnlyResult = await detectCapture(token, keyOnlyCapture.id);

    expect(
      keyOnlyResult.response.ok,
      `仅启用钥匙规则时自动识别失败: ${keyOnlyResult.body?.error || keyOnlyResult.response.status}`,
    );
    expect(
      keyOnlyResult.body?.data?.detected === false,
      "关闭手机规则后，手机截图不应被自动识别为命中目标",
    );

    phoneRule.enabled = true;
    await updateRule(token, phoneRule);

    const phoneCapture = await duplicateCapture(
      token,
      sourceCapture.image_path || sourceCapture.thumbnail_path,
    );
    const phoneResult = await detectCapture(token, phoneCapture.id);

    expect(
      phoneResult.response.ok,
      `恢复手机规则后自动识别失败: ${phoneResult.body?.error || phoneResult.response.status}`,
    );
    expect(
      phoneResult.body?.data?.detected === true,
      "恢复手机规则后，手机截图应被识别为命中目标",
    );
  } finally {
    phoneRule.enabled = originalPhoneEnabled;
    keyRule.enabled = originalKeyEnabled;
    await updateRule(token, phoneRule);
    await updateRule(token, keyRule);
    if (tempRuleId) {
      await deleteRule(token, tempRuleId);
    }
  }

  console.log("[auto-detect-rules-smoke] PASS");
};

main().catch((error) => {
  console.error("[auto-detect-rules-smoke] FAIL");
  console.error(error);
  process.exit(1);
});
