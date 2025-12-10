const Redis = require('ioredis');
const redis = new Redis();

class DistributedLock {
  constructor() {
    this.redis = redis;
  }

  async acquireLock(tournoiId, userId) {
    const lockKey = `${tournoiId}`;
    const sessionId = `user:${userId}`;
    const lock = await this.redis.get(lockKey);
    if (lock) {
        return false;
    }
    const result = await this.redis.set(lockKey, sessionId, 'NX', 'EX', 10);
    return result === 'OK';
  }

  async releaseLock(tournoiId, userId) {
    const lockKey = `${tournoiId}`;
    const sessionId = `user:${userId}`;
    // si ca existe plus ? cas a faire
    const currentValue = await this.redis.get(sessionId);
    if (currentValue === lockValue) {
      await this.redis.del(lockKey);
    }
  }
}

async function modify(tournamentId, userId, val) {
  const lockValue = `user:${userId}`;
  const expireTimeInSeconds = 10;

  const isLocked = await lock.acquireLock(tournamentId, lockValue, expireTimeInSeconds);
  
  if (isLocked) {
    try {
        //change
    } catch (err) {
        //err
    }
  } else {
     // retry
    }
}

module.exports = DistributedLock;