const { authenticateJWT } = require('../../common/jwt');

const startTournamentService = async (app, db, valkey, redlock) => {

  // Crée tournoi
  app.post('/tournaments', authenticateJWT, async (req, res) => {
    const { name, blinds } = req.body;
    const directorId = req.user.id;
    try {
      await db.query('BEGIN');
      const result = await db.query(
        'INSERT INTO tournaments (name, blinds, state, created_by) VALUES ($1, $2, $3, $4) RETURNING *',
        [name, JSON.stringify(blinds || []), 'not_started', directorId]
      );
      const tournament = result.rows[0];
      for (let i = 1; i <= 3; i++) {
        const table = await db.query('INSERT INTO tournament_tables (tournament_id, table_number) VALUES ($1, $2) RETURNING id', [tournament.id, i]);
        for (let j = 1; j <= 6; j++) {
          await db.query('INSERT INTO seats (table_id, seat_number, status) VALUES ($1, $2, $3)', [table.rows[0].id, j, 'empty']);
        }
      }
      await db.query('COMMIT');
      res.status(201).json(tournament);
    } catch (err) {
      await db.query('ROLLBACK');
      res.status(500).json({ error: 'Failed to create tournament' });
    }
  });

  // Supp tournoi
  app.delete('/tournaments/:id', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const lockKey = `lock:tournament:${id}`;
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 1000); 
      const result = await db.query('DELETE FROM tournaments WHERE id = $1 AND created_by = $2 RETURNING *', [id, req.user.id]);
      if (result.rowCount === 0) return res.status(403).json({ error: 'Access denied' });
      res.json({ message: 'Deleted' });
    } catch (err) {
      if (err.name === 'LockError') return res.status(409).json({ error: 'Busy' });
      res.status(500).json({ error: 'Delete failed' });
    } finally {
      if (lock) await lock.release(); 
    }
  });

  // meta jour tournoi
  app.patch('/tournaments/:id/level', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const { direction } = req.body;
    const lockKey = `lock:tournament:${id}`;
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 1000);
      const result = await db.query('SELECT blinds, current_level FROM tournaments WHERE id = $1', [id]);
      const t = result.rows[0];
      let newLevel = Math.max(1, Math.min(t.blinds.length, (t.current_level || 1) + direction));
      await db.query('UPDATE tournaments SET current_level = $1 WHERE id = $2', [newLevel, id]);
      const timerKey = `timer_state:${id}`;
      const stateRaw = await valkey.get(timerKey);
      if (stateRaw) {
        const state = JSON.parse(stateRaw);
        state.level = newLevel;
        state.remaining = 1200;
        await valkey.set(timerKey, JSON.stringify(state));
      }
      res.json({ message: 'Level updated', level: newLevel });
    } catch (err) {
      if (err.name === 'LockError') return res.status(409).json({ error: 'Busy' });
      res.status(500).json({ error: 'Update failed' });
    } finally {
      if (lock) await lock.release();
    }
  });

  // ajout blind
  app.post('/tournaments/:id/blinds', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const { sb, bb } = req.body;
    const lockKey = `lock:tournament:${id}`;
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 1000);
      const result = await db.query('SELECT blinds FROM tournaments WHERE id = $1', [id]);
      const currentBlinds = result.rows[0].blinds || [];
      currentBlinds.push({ sb: parseInt(sb), bb: parseInt(bb) });
      await db.query('UPDATE tournaments SET blinds = $1 WHERE id = $2', [JSON.stringify(currentBlinds), id]);
      res.json({ message: "Added", blinds: currentBlinds });
    } catch (err) {
      if (err.name === 'LockError') return res.status(409).json({ error: 'Busy' });
      res.status(500).json({ error: "Failed" });
    } finally {
      if (lock) await lock.release();
    }
  });

  // ajout table
  app.post('/tournaments/:id/tables', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const { seatsPerTable = 6 } = req.body;
    const lockKey = `lock:tournament:${id}`;
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 2000);
      await db.query('BEGIN');
      const lastTable = await db.query('SELECT MAX(table_number) as last_num FROM tournament_tables WHERE tournament_id = $1', [id]);
      const nextNum = (lastTable.rows[0].last_num || 0) + 1;
      const table = await db.query('INSERT INTO tournament_tables (tournament_id, table_number) VALUES ($1, $2) RETURNING id', [id, nextNum]);
      for (let i = 1; i <= seatsPerTable; i++) {
        await db.query('INSERT INTO seats (table_id, seat_number, status) VALUES ($1, $2, $3)', [table.rows[0].id, i, 'empty']);
      }
      await db.query('COMMIT');
      res.status(201).json({ message: `Table ${nextNum} created` });
    } catch (err) {
      await db.query('ROLLBACK');
      if (err.name === 'LockError') return res.status(409).json({ error: 'Busy' });
      res.status(500).json({ error: 'Failed' });
    } finally {
      if (lock) await lock.release();
    }
  });

  // recup liste tournois
  app.get('/tournaments', authenticateJWT, async (req, res) => {
    const result = await db.query('SELECT * FROM tournaments WHERE created_by = $1 ORDER BY id DESC', [req.user.id]);
    res.json(result.rows);
  });

  // recup info tournoi
  app.get('/tournaments/:id', authenticateJWT, async (req, res) => {
    const tournament = await db.query('SELECT * FROM tournaments WHERE id = $1', [req.params.id]);
    if (tournament.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const players = await db.query('SELECT id, username, chips, is_eliminated FROM players WHERE tournament_id = $1 ORDER BY chips DESC', [req.params.id]);
    const data = tournament.rows[0];
    const timer = await valkey.get(`timer_state:${req.params.id}`);
    if (timer) {
      const clock = JSON.parse(timer);
      data.remaining = clock.remaining;
      data.state = clock.status === 'running' ? 'live' : 'paused';
      data.currentLevel = clock.level;
    }
    data.players = players.rows;
    res.json(data);
  });

  // recup liste table tournoi
  app.get('/tournaments/:id/tables', authenticateJWT, async (req, res) => {
    const result = await db.query(`
      SELECT tt.id, tt.table_number, JSON_AGG(JSON_BUILD_OBJECT('seat_number', s.seat_number, 'player', 
      CASE WHEN p.username IS NOT NULL THEN JSON_BUILD_OBJECT('username', p.username) ELSE NULL END) 
      ORDER BY s.seat_number ASC) AS seats FROM tournament_tables tt 
      JOIN seats s ON tt.id = s.table_id LEFT JOIN players p ON s.player_id = p.id 
      WHERE tt.tournament_id = $1 GROUP BY tt.id, tt.table_number ORDER BY tt.table_number ASC`, [req.params.id]);
    res.json(result.rows);
  });

  // info tournoi en temps réel
  const pollClocks = async () => {
    const liveTournaments = await db.query("SELECT id FROM tournaments WHERE state = 'live'");
    for (const t of liveTournaments.rows) {
      try {
        const response = await fetch(`http://localhost:3000/timers/${t.id}/status`);
        const clockData = await response.json();
        if (clockData.remaining <= 0) {
          console.log(`Tournament ${t.id} shifting to next blind level.`);
        }
      } catch (e) {
        console.error("Polling error", e);
      }
    }
  };
  setInterval(pollClocks, 5000);
};

module.exports = startTournamentService;