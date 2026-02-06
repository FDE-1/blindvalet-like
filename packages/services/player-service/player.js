const { authenticateJWT } = require('../../common/jwt');

const startPlayerService = (app, db, amqpChannel, valkey, redlock) => {
  
  // Ajoute joueur
  app.post('/players', authenticateJWT, async (req, res) => {
    const { username, tournament_id, chips } = req.body;
    const lockKey = `lock:tournament:${tournament_id}`;
    const lockTTL = 1000;
    
    let lock;
    try {
      lock = await redlock.acquire([lockKey], lockTTL);

      await db.query('BEGIN');

      const playerResult = await db.query(
        'INSERT INTO players (username, tournament_id, chips, is_eliminated) VALUES ($1, $2, $3, false) RETURNING *',
        [username, tournament_id, chips || 10000]
      );
      const newPlayer = playerResult.rows[0];

      const availableSeatRes = await db.query(`
            SELECT s.id, tt.table_number, s.seat_number
            FROM seats s
            JOIN tournament_tables tt ON s.table_id = tt.id
            WHERE tt.tournament_id = $1 AND s.player_id IS NULL
            ORDER BY tt.table_number ASC, s.seat_number ASC
            LIMIT 1 FOR UPDATE SKIP LOCKED`, 
      [tournament_id]
      );

      if (availableSeatRes.rows.length === 0) {
        throw new Error('NO_SEATS_AVAILABLE');
      }

      const seat = availableSeatRes.rows[0];

      await db.query('UPDATE seats SET player_id = $1 WHERE id = $2', [newPlayer.id, seat.id]);
      await db.query('COMMIT');

      // Valkey pour UI 
      const valkeyKey = `seating:${tournament_id}:table:${seat.table_number}`;
      const currentTableState = await valkey.get(valkeyKey);
      let tableData = currentTableState ? JSON.parse(currentTableState) : { seats: [] };
        
      tableData.seats[seat.seat_number - 1] = { username: newPlayer.username, chips: newPlayer.chips };
      await valkey.set(valkeyKey, JSON.stringify(tableData));

      res.status(201).json(newPlayer);
    } catch (err) {
      await db.query('ROLLBACK');
      if (err.name === 'LockError') return res.status(409).json({ error: 'Resource busy' });
      res.status(err.message === 'NO_SEATS_AVAILABLE' ? 400 : 500).json({ error: err.message });
    } finally {
      if (lock) await lock.release();
    }
  });

  // Elimination
  app.put('/players/:id', authenticateJWT, async (req, res) => {
    const { id } = req.params;
    const { chips, is_eliminated, tournament_id } = req.body;
    const lockKey = `lock:tournament:${tournament_id}`;
    
    let lock;
    try {
      lock = await redlock.acquire([lockKey], 1000);

      await db.query('BEGIN'); 

      const result = await db.query(
        'UPDATE players SET chips = $1, is_eliminated = $2 WHERE id = $3 RETURNING *',
        [chips, is_eliminated, id]
      );

      if (result.rows.length === 0) {
        await db.query('ROLLBACK');
        return res.status(404).json({ error: 'Player not found' });
      }

      let seatInfo = null;
      if (is_eliminated) {
        const seatUpdate = await db.query(`
                UPDATE seats SET player_id = NULL 
                WHERE player_id = $1 RETURNING table_id, seat_number`, [id]);

        if (seatUpdate.rows.length > 0) {
          const tableRes = await db.query(
            'SELECT table_number FROM tournament_tables WHERE id = $1',
            [seatUpdate.rows[0].table_id]
          );
          seatInfo = { table_number: tableRes.rows[0].table_number, seat_number: seatUpdate.rows[0].seat_number };
        }
      }

      await db.query('COMMIT');
      // Envoie a table-service qui écoute via RabbitMQ
      amqpChannel.sendToQueue('player_events', Buffer.from(JSON.stringify({
        type: 'PLAYER_ELIMINATED',
        playerId: id,
        tournamentId: tournament_id
      })), { persistent: true });

      res.json(result.rows[0]);
    } catch (err) {
      await db.query('ROLLBACK');
      if (err.name === 'LockError') return res.status(409).json({ error: 'Resource busy' });
      res.status(500).json({ error: 'Update failed' });
    } finally {
      if (lock) await lock.release();
    }
  });

  // Recupère joueur
  app.get('/players/:id',authenticateJWT, async (req, res) => {
    const { id } = req.params;
    try {
      const result = await db.query('SELECT * FROM players WHERE id = $1', [id]);
      if (result.rows.length === 0) return res.status(404).json({ error: 'Player not found' });
      res.json(result.rows[0]);
    } catch (err) {
      res.status(500).json({ error: 'Database error' });
    }
  });

  // Change place
  app.patch('/players/:id/seat', authenticateJWT, async (req, res) => {
    const { id } = req.params; 
    const { table_number, seat_number, tournament_id } = req.body;
    const lockKey = `lock:tournament:${tournament_id}`;

    let lock;
    try {
      lock = await redlock.acquire([lockKey], 1000);

      const tableRes = await db.query(
        'SELECT id FROM tournament_tables WHERE tournament_id = $1 AND table_number = $2',
        [tournament_id, table_number]
      );

      if (tableRes.rows.length === 0) return res.status(404).json({ error: 'Table not found' });
      const tableId = tableRes.rows[0].id;

      await db.query('UPDATE seats SET player_id = NULL WHERE player_id = $1', [id]);

      const updateSeat = await db.query(
        'UPDATE seats SET player_id = $1 WHERE table_id = $2 AND seat_number = $3 RETURNING *',
        [id, tableId, seat_number]
      );

      if (updateSeat.rowCount === 0) {
        return res.status(400).json({ error: 'Seat does not exist at this table' });
      }

      res.json({ message: 'Player moved successfully' });
    } catch (err) {
      if (err.name === 'LockError') return res.status(409).json({ error: 'Resource busy' });
      res.status(500).json({ error: 'Failed to move player' });
    } finally {
      if (lock) await lock.release();
    }
  });
};

module.exports = startPlayerService;