import { Client as MinioClient } from "minio";
import { randomUUID } from "crypto";
import { config } from "./index";

const minioClient = new MinioClient({
  endPoint: config.minio.endpoint,
  port: config.minio.port,
  useSSL: config.minio.useSSL,
  accessKey: config.minio.accessKey,
  secretKey: config.minio.secretKey,
});

const DATA_URL_PATTERN = /^data:(.+?);base64,(.+)$/;
const DEFAULT_URL_EXPIRY = 60 * 60 * 24 * 7;
let minioReady = false;

const getExtensionFromMime = (mimeType: string) => {
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("gif")) return "gif";
  return "jpg";
};

const getContentTypeFromExtension = (extension: string) => {
  switch (extension) {
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    default:
      return "image/jpeg";
  }
};

export const ensureMinioBucket = async () => {
  minioReady = false;
  const bucketExists = await minioClient.bucketExists(config.minio.bucketName);

  if (!bucketExists) {
    await minioClient.makeBucket(config.minio.bucketName, "us-east-1");
  }

  minioReady = true;
};

export const isMinioReady = () => minioReady;

export const assertMinioReady = () => {
  if (!minioReady) {
    throw new Error("Object storage is unavailable");
  }
};

export const isDataUrl = (value?: string | null) => {
  return Boolean(value && DATA_URL_PATTERN.test(value));
};

export const uploadBase64Image = async (
  dataUrl: string,
  objectPrefix = "records",
) => {
  assertMinioReady();

  const matched = dataUrl.match(DATA_URL_PATTERN);
  if (!matched) {
    throw new Error("Invalid data url");
  }

  const [, mimeType, base64Payload] = matched;
  const extension = getExtensionFromMime(mimeType);
  const objectName = `${objectPrefix}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  const buffer = Buffer.from(base64Payload, "base64");

  await minioClient.putObject(
    config.minio.bucketName,
    objectName,
    buffer,
    buffer.length,
    {
      "Content-Type": mimeType || getContentTypeFromExtension(extension),
    },
  );

  return objectName;
};

export const getSignedObjectUrl = async (objectName: string) => {
  assertMinioReady();
  return minioClient.presignedGetObject(
    config.minio.bucketName,
    objectName,
    DEFAULT_URL_EXPIRY,
  );
};

export const resolveStoredImagePath = async (storedPath?: string | null) => {
  if (!storedPath) {
    return storedPath || null;
  }

  if (
    storedPath.startsWith("http://") ||
    storedPath.startsWith("https://") ||
    storedPath.startsWith("data:")
  ) {
    return storedPath;
  }

  if (!minioReady) {
    return storedPath;
  }

  try {
    return await getSignedObjectUrl(storedPath);
  } catch (error) {
    console.error("Resolve stored image path error:", error);
    return storedPath;
  }
};

export const enrichRecordImages = async <
  T extends { image_path?: string | null; thumbnail_path?: string | null },
>(
  record: T,
) => {
  return {
    ...record,
    image_path: await resolveStoredImagePath(record.image_path),
    thumbnail_path: await resolveStoredImagePath(record.thumbnail_path),
  };
};

export const enrichRecordListImages = async <
  T extends { image_path?: string | null; thumbnail_path?: string | null },
>(
  records: T[],
) => {
  return Promise.all(records.map((record) => enrichRecordImages(record)));
};
