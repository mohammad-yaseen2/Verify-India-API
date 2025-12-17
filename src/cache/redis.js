// src/cache/redis.js
const dummyCache = new Map();
const dummyExpiryTimers = new Map();
let useDummy = !process.env.REDIS_URL;
let redisClient = null;

async function connectRedis() {
  if (useDummy) {
    console.log('📦 Using dummy in-memory cache (no REDIS_URL set)');
    return null;
  }

  try {
    const { createClient } = require('redis');
    redisClient = createClient({ url: process.env.REDIS_URL });
    redisClient.on('error', (err) => console.error('Redis Error:', err));
    await redisClient.connect();
    console.log('✅ Redis connected');
    return redisClient;
  } catch (err) {
    console.error('❌ Redis connect failed, falling back to in-memory cache:', err.message);
    useDummy = true;
    redisClient = null;
    return null;
  }
}

function getRedisClient() {
  return useDummy ? null : redisClient;
}

function isDummyCache() {
  return useDummy;
}

async function cacheGet(key) {
  if (useDummy) {
    return dummyCache.has(key) ? dummyCache.get(key) : null;
  }
  if (!redisClient) return null;

  const data = await redisClient.get(key);
  if (!data) return null;

  try {
    return JSON.parse(data);
  } catch (err) {
    console.error('Redis parse error:', err.message);
    return null;
  }
}

async function cacheSet(key, value, expirySeconds = 3600) {
  if (useDummy) {
    dummyCache.set(key, value);

    if (dummyExpiryTimers.has(key)) {
      clearTimeout(dummyExpiryTimers.get(key));
    }
    const timer = setTimeout(() => {
      dummyCache.delete(key);
      dummyExpiryTimers.delete(key);
    }, expirySeconds * 1000);
    dummyExpiryTimers.set(key, timer);
    return true;
  }

  if (!redisClient) return false;

  await redisClient.setEx(key, expirySeconds, JSON.stringify(value));
  return true;
}

async function cacheDelete(key) {
  if (useDummy) {
    if (dummyExpiryTimers.has(key)) {
      clearTimeout(dummyExpiryTimers.get(key));
      dummyExpiryTimers.delete(key);
    }
    return dummyCache.delete(key);
  }

  if (!redisClient) return false;
  await redisClient.del(key);
  return true;
}

module.exports = { connectRedis, getRedisClient, cacheGet, cacheSet, cacheDelete, isDummyCache };