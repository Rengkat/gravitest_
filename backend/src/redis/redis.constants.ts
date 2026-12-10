// Kept in its own file so services can import the token without importing the module
// (which would create a cycle: RedisModule -> CacheService -> RedisModule).
export const REDIS_CLIENT = 'REDIS_CLIENT';
