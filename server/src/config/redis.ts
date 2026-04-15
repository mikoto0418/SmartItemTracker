import { createClient } from "redis";
import { config } from "./index";

let redisReady = false;

const redisClient = createClient({
  socket: {
    host: config.redis.host,
    port: config.redis.port,
    connectTimeout: 2000,
    reconnectStrategy: () => false,
  },
  password: config.redis.password || undefined,
});

redisClient.on("error", (err) => {
  redisReady = false;
  console.error("Redis Client Error", err);
});
redisClient.on("ready", () => {
  redisReady = true;
  console.log("Redis connected");
});
redisClient.on("end", () => {
  redisReady = false;
});

export const connectRedis = async () => {
  if (redisClient.isOpen) {
    redisReady = true;
    return redisClient;
  }

  await redisClient.connect();
  redisReady = true;
  return redisClient;
};

export const getCache = async (key: string) => {
  if (!redisReady || !redisClient.isOpen) {
    return null;
  }

  try {
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    redisReady = false;
    console.error("Redis getCache error", error);
    return null;
  }
};

export const setCache = async (key: string, value: any, ttl?: number) => {
  if (!redisReady || !redisClient.isOpen) {
    return;
  }

  const stringValue = JSON.stringify(value);

  try {
    if (ttl) {
      await redisClient.setEx(key, ttl, stringValue);
    } else {
      await redisClient.set(key, stringValue);
    }
  } catch (error) {
    redisReady = false;
    console.error("Redis setCache error", error);
  }
};

export const deleteCache = async (key: string) => {
  if (!redisReady || !redisClient.isOpen) {
    return;
  }

  try {
    await redisClient.del(key);
  } catch (error) {
    redisReady = false;
    console.error("Redis deleteCache error", error);
  }
};

export const deleteCachePattern = async (pattern: string) => {
  if (!redisReady || !redisClient.isOpen) {
    return;
  }

  try {
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
  } catch (error) {
    redisReady = false;
    console.error("Redis deleteCachePattern error", error);
  }
};

export default redisClient;
