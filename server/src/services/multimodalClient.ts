import { config } from "../config";
import { resolveStoredImagePath } from "../config/minio";

export interface MultimodalCandidateItemType {
  id: number;
  name: string;
  icon?: string | null;
  color?: string | null;
  promptHint?: string | null;
  excludeHint?: string | null;
  confidenceThreshold?: number | null;
  mappedItemTypeId?: number | null;
  mappedItemTypeName?: string | null;
}

export interface MultimodalRecognitionResult {
  matched: boolean;
  itemTypeName?: string;
  itemName?: string;
  locationDesc?: string;
  confidence?: number;
  reason?: string;
  rawContent?: string;
}

interface CaptureContext {
  cameraName?: string | null;
  cameraLocation?: string | null;
  cameraLocationDesc?: string | null;
  capturedAt?: string | null;
}

interface OpenAICompatMessageContentText {
  type: "text";
  text: string;
}

interface OpenAICompatMessageContentImage {
  type: "image_url";
  image_url: {
    url: string;
  };
}

const PROVIDER_DEFAULT_BASE_URL: Record<string, string> = {
  zhipu: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
  modelscope: "https://api-inference.modelscope.cn/v1/chat/completions",
  siliconflow: "https://api.siliconflow.cn/v1/chat/completions",
};

const SYSTEM_DEFAULT_EXCLUDE_RULES = [
  "只把真实存在于当前场景中的实体物品当作目标，不要把画、海报、贴纸、包装印刷图案、屏幕内容、照片、反光、镜像、LOGO、卡通图案、装饰图案当作真实物体。",
  "如果看到的是物品图片、商品包装上的印刷图、屏幕展示图或平面图案，而不是真实三维物体，必须判定为未命中。",
  "优先识别可实际拿取、摆放、佩戴或放置在场景中的真实物品，不要把背景里的图像元素误判成物体。",
];

const buildPrompt = (
  candidateItemTypes: MultimodalCandidateItemType[],
  context: CaptureContext,
  extraPromptHint?: string | null,
) => {
  const cameraName = context.cameraName || "未提供";
  const cameraLocation = context.cameraLocation || "未提供";
  const cameraLocationDesc = context.cameraLocationDesc || "未提供";
  const capturedAt = context.capturedAt || "未提供";
  const candidateDescriptions = candidateItemTypes.map((item) => {
    const hints: string[] = [];

    if (item.promptHint) {
      hints.push(`识别要求：${item.promptHint}`);
    }

    if (item.excludeHint) {
      hints.push(`排除要求：${item.excludeHint}`);
    }

    if (typeof item.confidenceThreshold === "number") {
      hints.push(`最低置信度：${item.confidenceThreshold}`);
    }

    return `- ${item.name}${hints.length > 0 ? `；${hints.join("；")}` : ""}`;
  });

  return [
    "你是“智能找东西系统”的自动识别引擎，需要从截图里判断目标物品是否出现。",
    "以下基础判断规则属于系统内置常识，必须始终遵守：",
    ...SYSTEM_DEFAULT_EXCLUDE_RULES.map((rule) => `- ${rule}`),
    ...(extraPromptHint && extraPromptHint.trim()
      ? [
          "以下是仅对当前这张截图生效的补充提示：",
          `- ${extraPromptHint.trim()}`,
          "如果补充提示和画面事实冲突，以画面中真实可见内容为准。",
        ]
      : []),
    "候选规则仅限以下列表，必须原样选择其中一个 display_name：",
    ...candidateDescriptions,
    "如果画面中没有明确出现候选物品，或者无法足够确定，请返回 matched=false。",
    "如果识别成功，请返回 matched=true，并给出：",
    "1. itemTypeName：必须是候选规则 display_name 之一，且与候选值完全一致",
    "2. itemName：适合直接写入系统记录的简短名称，通常与物品类型一致或更具体",
    "3. locationDesc：简短位置描述，优先描述画面内相对位置或摆放状态，不要编造画面外信息",
    "4. confidence：0 到 1 之间的小数",
    "5. reason：一句简短依据",
    "请严格输出 JSON，不要输出 Markdown，不要解释。",
    "成功示例：",
    '{"matched":true,"itemTypeName":"手机","itemName":"手机","locationDesc":"画面左侧被手拿着","confidence":0.92,"reason":"可见手机机身和摄像头模组"}',
    "失败示例：",
    '{"matched":false,"reason":"画面中未明确出现候选物品"}',
    "以下是截图上下文，仅作为辅助参考，不要覆盖你对画面的真实判断：",
    `- 摄像头名称：${cameraName}`,
    `- 摄像头位置：${cameraLocation}`,
    `- 摄像头位置补充：${cameraLocationDesc}`,
    `- 截图时间：${capturedAt}`,
  ].join("\n");
};

const parseResponseContent = (content: unknown) => {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }

        if (
          item &&
          typeof item === "object" &&
          "text" in item &&
          typeof item.text === "string"
        ) {
          return item.text;
        }

        return "";
      })
      .join("")
      .trim();
  }

  return "";
};

const extractJsonObject = (rawContent: string) => {
  const fencedMatch = rawContent.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch?.[1]?.trim() || rawContent.trim();

  try {
    return JSON.parse(candidate);
  } catch (error) {
    const firstBraceIndex = candidate.indexOf("{");
    const lastBraceIndex = candidate.lastIndexOf("}");

    if (firstBraceIndex >= 0 && lastBraceIndex > firstBraceIndex) {
      return JSON.parse(candidate.slice(firstBraceIndex, lastBraceIndex + 1));
    }

    throw new Error(`多模态模型未返回合法 JSON：${rawContent}`);
  }
};

const normalizeConfidence = (value: unknown) => {
  const numericValue = Number(value);

  if (Number.isNaN(numericValue)) {
    return undefined;
  }

  if (numericValue < 0) {
    return 0;
  }

  if (numericValue > 1) {
    return 1;
  }

  return Number(numericValue.toFixed(4));
};

const isPrivateOrLocalHost = (hostName: string) => {
  const lowerHostName = hostName.toLowerCase();

  if (["localhost", "127.0.0.1", "::1"].includes(lowerHostName)) {
    return true;
  }

  if (lowerHostName.startsWith("10.")) {
    return true;
  }

  if (lowerHostName.startsWith("192.168.")) {
    return true;
  }

  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lowerHostName)) {
    return true;
  }

  return false;
};

const buildProviderImagePayload = async (
  provider: string,
  imageUrl: string,
) => {
  if (provider === "modelscope") {
    if (imageUrl.startsWith("data:")) {
      throw new Error(
        "ModelScope API-Inference 当前不适合直接处理 data URL 图片，请改用公网可访问图片 URL",
      );
    }

    if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
      const parsedUrl = new URL(imageUrl);

      if (isPrivateOrLocalHost(parsedUrl.hostname)) {
        throw new Error(
          "ModelScope API-Inference 当前需要公网可访问图片 URL，本地 localhost / MinIO 链接无法被其服务端读取",
        );
      }

      return imageUrl;
    }

    throw new Error("ModelScope API-Inference 当前需要公网可访问图片 URL");
  }

  return imageUrlToDataUrl(imageUrl);
};

const findAllowedItemTypeName = (
  value: unknown,
  candidateItemTypes: MultimodalCandidateItemType[],
) => {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalizedValue = value.trim();
  if (!normalizedValue) {
    return undefined;
  }

  const matchedItem = candidateItemTypes.find(
    (item) => item.name.toLowerCase() === normalizedValue.toLowerCase(),
  );

  return matchedItem?.name;
};

const imageUrlToDataUrl = async (imageUrl: string) => {
  if (imageUrl.startsWith("data:")) {
    return imageUrl;
  }

  const resolvedImageUrl =
    imageUrl.startsWith("http://") || imageUrl.startsWith("https://")
      ? imageUrl
      : ((await resolveStoredImagePath(imageUrl)) as string);

  if (
    !resolvedImageUrl ||
    (!resolvedImageUrl.startsWith("http://") &&
      !resolvedImageUrl.startsWith("https://") &&
      !resolvedImageUrl.startsWith("data:"))
  ) {
    throw new Error(`截图图片地址不可用：${imageUrl}`);
  }

  if (resolvedImageUrl.startsWith("data:")) {
    return resolvedImageUrl;
  }

  const response = await fetch(resolvedImageUrl);
  if (!response.ok) {
    throw new Error(`下载截图失败：${response.status}`);
  }

  const contentType = response.headers.get("content-type") || "image/jpeg";
  const buffer = Buffer.from(await response.arrayBuffer());

  return `data:${contentType};base64,${buffer.toString("base64")}`;
};

export const recognizeImageWithMultimodal = async ({
  imageUrl,
  candidateItemTypes,
  captureContext,
  extraPromptHint,
}: {
  imageUrl: string;
  candidateItemTypes: MultimodalCandidateItemType[];
  captureContext: CaptureContext;
  extraPromptHint?: string | null;
}): Promise<MultimodalRecognitionResult> => {
  if (!config.multimodal.enabled) {
    throw new Error("Multimodal recognition is disabled");
  }

  if (
    !["zhipu", "modelscope", "siliconflow"].includes(config.multimodal.provider)
  ) {
    throw new Error(
      `Unsupported multimodal provider: ${config.multimodal.provider}`,
    );
  }

  if (!config.multimodal.apiKey) {
    throw new Error("MULTIMODAL_API_KEY is not configured");
  }

  if (candidateItemTypes.length === 0) {
    throw new Error(
      "No active item types available for multimodal recognition",
    );
  }

  const prompt = buildPrompt(
    candidateItemTypes,
    captureContext,
    extraPromptHint,
  );
  const providerImageUrl = await buildProviderImagePayload(
    config.multimodal.provider,
    imageUrl,
  );
  const messages: Array<{
    role: "system" | "user";
    content:
      | string
      | Array<OpenAICompatMessageContentText | OpenAICompatMessageContentImage>;
  }> = [
    {
      role: "system",
      content: "你是一个严格遵守 JSON 输出约束的视觉识别助手。",
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: prompt,
        },
        {
          type: "image_url",
          image_url: {
            url: providerImageUrl,
          },
        },
      ],
    },
  ];

  const response = await fetch(
    config.multimodal.baseUrl ||
      PROVIDER_DEFAULT_BASE_URL[config.multimodal.provider],
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.multimodal.apiKey}`,
      },
      body: JSON.stringify({
        model: config.multimodal.model,
        messages,
        temperature: 0.1,
        max_tokens: config.multimodal.maxTokens,
      }),
      signal: AbortSignal.timeout(config.multimodal.timeoutMs),
    },
  );

  const rawText = await response.text();
  let body: any = null;

  try {
    body = rawText ? JSON.parse(rawText) : null;
  } catch (error) {
    throw new Error(
      `${config.multimodal.provider} 接口返回了非 JSON 内容：${rawText}`,
    );
  }

  if (!response.ok) {
    throw new Error(
      (typeof body === "string" && body) ||
        body?.error?.message ||
        body?.message ||
        body?.error?.code ||
        `${config.multimodal.provider} 多模态识别请求失败`,
    );
  }

  const rawContent = parseResponseContent(body?.choices?.[0]?.message?.content);
  const parsedResult = extractJsonObject(rawContent);

  if (!parsedResult?.matched) {
    return {
      matched: false,
      reason:
        typeof parsedResult?.reason === "string" && parsedResult.reason.trim()
          ? parsedResult.reason.trim()
          : "模型未识别到候选物品",
      rawContent,
    };
  }

  const allowedItemTypeName = findAllowedItemTypeName(
    parsedResult.itemTypeName,
    candidateItemTypes,
  );

  if (!allowedItemTypeName) {
    return {
      matched: false,
      reason: "模型返回的物品类型不在允许列表中",
      rawContent,
    };
  }

  return {
    matched: true,
    itemTypeName: allowedItemTypeName,
    itemName:
      typeof parsedResult.itemName === "string" && parsedResult.itemName.trim()
        ? parsedResult.itemName.trim()
        : allowedItemTypeName,
    locationDesc:
      typeof parsedResult.locationDesc === "string" &&
      parsedResult.locationDesc.trim()
        ? parsedResult.locationDesc.trim()
        : undefined,
    confidence: normalizeConfidence(parsedResult.confidence) ?? 0.7,
    reason:
      typeof parsedResult.reason === "string" && parsedResult.reason.trim()
        ? parsedResult.reason.trim()
        : undefined,
    rawContent,
  };
};
