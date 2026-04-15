import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const config = {
  port: parseInt(process.env.PORT || "5000", 10),
  nodeEnv: process.env.NODE_ENV || "development",

  db: {
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT || "5432", 10),
    database: process.env.DB_NAME || "smart_item_tracker",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "postgres",
  },

  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379", 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  minio: {
    endpoint: process.env.MINIO_ENDPOINT || "localhost",
    port: parseInt(process.env.MINIO_PORT || "9000", 10),
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey: process.env.MINIO_ACCESS_KEY || "minioadmin",
    secretKey: process.env.MINIO_SECRET_KEY || "minioadmin",
    bucketName: process.env.MINIO_BUCKET_NAME || "item-tracker",
  },

  jwt: {
    secret: process.env.JWT_SECRET || "default-secret-change-in-production",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },

  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
  },

  detector: {
    enabled: process.env.DETECTOR_ENABLED !== "false",
    baseUrl: process.env.DETECTOR_BASE_URL || "http://127.0.0.1:8010",
    timeoutMs: parseInt(process.env.DETECTOR_TIMEOUT_MS || "15000", 10),
    targetLabel: process.env.DETECTOR_TARGET_LABEL || "cell phone",
    dedupWindowSeconds: parseInt(
      process.env.DETECTOR_DEDUP_WINDOW_SECONDS || "30",
      10,
    ),
  },

  multimodal: {
    enabled: process.env.MULTIMODAL_ENABLED === "true",
    provider: process.env.MULTIMODAL_PROVIDER || "siliconflow",
    apiKey: process.env.MULTIMODAL_API_KEY || "",
    model: process.env.MULTIMODAL_MODEL || "Qwen/Qwen2.5-VL-72B-Instruct",
    baseUrl:
      process.env.MULTIMODAL_BASE_URL ||
      "https://api.siliconflow.cn/v1/chat/completions",
    timeoutMs: parseInt(process.env.MULTIMODAL_TIMEOUT_MS || "30000", 10),
    maxTokens: parseInt(process.env.MULTIMODAL_MAX_TOKENS || "512", 10),
  },
};
