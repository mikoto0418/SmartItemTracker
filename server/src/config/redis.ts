import { createClient } from 'redis';
import { config } from './index';

const redisClient = createClient({
  socket: {
    host: config.redis.host,
    port: config.redis.port,
  },
  password: config.redis.password || undefined,
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));
redisClient.on('connect', () => console.log('Redis connected'));

export const connectRedis = async () => {
  await redisClient.connect();
  return redisClient;
};

export const getCache = async (key: string) => {
  const data = await redisClient.get(key);
  return data ? JSON.parse(data) : null;
};

export const setCache = async (key: string, value: any, ttl?: number) => {
  const stringValue = JSON.stringify(value);
  if (ttl) {
    await redisClient.setEx(key, ttl, stringValue);
  } else {
    await redisClient.set(key, stringValue);
  }
};

export const deleteCache = async (key: string) => {
  await redisClient.del(key);
};

export const deleteCachePattern = async (pattern: string) => {
  const keys = await redisClient.keys(pattern);
  if (keys.length > 0) {
    await redisClient.del(keys);
  }
};

export default redisClient;