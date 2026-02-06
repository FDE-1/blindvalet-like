const { authenticateJWT } = require('../../common/jwt');

const startClockService = async (app, db, valkey, redlock, amqpChannel) => {
  const activeTimers = new Map();

  // Start or Resume Timer
  app.post('/timers/:id/start', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const lockKey = `locks:timer:${id}`;
    
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 10000);

      const existing = await valkey.get(`timer_state:${id}`);
      let state;

      if (existing) {
        state = JSON.parse(existing);
        // Running = erreur
        if (state.status === 'running') {
          await lock.release();
          return res.status(400).json({ error: 'Timer already running' });
        }
        // Change état
        state.status = 'running';
      } else {
        // Start
        state = { id, status: 'running', level: 1, remaining: 1200 };
      }

      await valkey.set(`timer_state:${id}`, JSON.stringify(state));
      await db.query('UPDATE tournaments SET state = $1 WHERE id = $2', ['live', id]);

      // Start timer
      const interval = setInterval(async () => {
        state.remaining -= 1;
        await valkey.set(`timer_state:${id}`, JSON.stringify(state));
        
        if (state.remaining <= 0) {
          amqpChannel.sendToQueue('clock_events', Buffer.from(JSON.stringify({ type: 'LEVEL_UP', id })));
        }
      }, 1000);

      activeTimers.set(id, interval);

      await lock.release();
      res.status(200).json({ status: 'Clock started/resumed', state });

    } catch (err) {
      if (lock) await lock.release();
      res.status(423).json({ error: 'Could not acquire lock or internal error' });
    }
  });

  // Pause
  app.post('/timers/:id/pause', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const lockKey = `locks:timer:${id}`;
    
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 10000);

      const interval = activeTimers.get(id);
      if (interval) {
        clearInterval(interval);
        activeTimers.delete(id);
      }

      const existing = await valkey.get(`timer_state:${id}`);
      if (existing) {
        const state = JSON.parse(existing);
        state.status = 'paused';
        await valkey.set(`timer_state:${id}`, JSON.stringify(state));
      }
      
      await db.query('UPDATE tournaments SET state = $1 WHERE id = $2', ['paused', id]);
      
      await lock.release();
      res.json({ status: 'Clock paused' });
    } catch (err) {
      if (lock) await lock.release();
      res.status(423).json({ error: 'Could not acquire lock or internal error' });
    }
  });

  // Get status
  app.get('/timers/:id/status', authenticateJWT, async (req, res) => {
    const state = await valkey.get(`timer_state:${req.params.id}`);
    res.json(JSON.parse(state));
  });
};

module.exports = startClockService;