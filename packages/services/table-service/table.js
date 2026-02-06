const startTableService = async (app, db, amqpChannel, valkey, redlock) => {
  const queue = 'player_events';
  await amqpChannel.assertQueue(queue, { persistent: true });

  const movePlayer = async (playerId, tournamentId, oldSeatId, newSeatId) => {
    try {
      await db.query('BEGIN');

      const tableInfo = await db.query(`
                SELECT 
                    (SELECT table_number FROM tournament_tables tt JOIN seats s ON s.table_id = tt.id WHERE s.id = $1) as old_table,
                    (SELECT table_number FROM tournament_tables tt JOIN seats s ON s.table_id = tt.id WHERE s.id = $2) as new_table
            `, [oldSeatId, newSeatId]);

      const { old_table, new_table } = tableInfo.rows[0];

      await db.query('UPDATE seats SET player_id = NULL WHERE id = $1', [oldSeatId]);
      await db.query('UPDATE seats SET player_id = $1 WHERE id = $2', [playerId, newSeatId]);

      await db.query('COMMIT');

      const checkStatus = await db.query(`
                SELECT tt.table_number, COUNT(s.player_id) as count
                FROM tournament_tables tt
                LEFT JOIN seats s ON tt.id = s.table_id
                WHERE tt.tournament_id = $1
                GROUP BY tt.table_number
                ORDER BY tt.table_number ASC`, [tournamentId]);

      console.log("--- REBALANCE COMPLETE ---");
      console.log(`Moved Player ID ${playerId} from Table ${old_table} to Table ${new_table}`);
      console.table(checkStatus.rows);

    } catch (err) {
      await db.query('ROLLBACK');
      console.error("MovePlayer Error:", err);
    }
  };

  const performTournamentRebalance = async (tournamentId) => {
    const lockKey = `lock:rebalance:${tournamentId}`;
    const lockTTL = 5000;

    let lock;
    try {
      lock = await redlock.acquire([lockKey], lockTTL);

      try {
        const tables = await db.query(`
                    SELECT tt.id, tt.table_number, COUNT(s.player_id) as player_count
                    FROM tournament_tables tt
                    LEFT JOIN seats s ON tt.id = s.table_id
                    WHERE tt.tournament_id = $1
                    GROUP BY tt.id, tt.table_number
                    ORDER BY tt.table_number ASC`, [tournamentId]);

        const tableData = tables.rows.map(t => ({...t, player_count: parseInt(t.player_count)}));
        const totalPlayers = tableData.reduce((sum, t) => sum + t.player_count, 0);
        const maxSeatsPerTable = 6;

        // COLLAPSING
        if (tableData.length > 1 && totalPlayers <= (tableData.length - 1) * maxSeatsPerTable) {
          const tableToCollapse = tableData[tableData.length - 1]; 
          console.log(`Collapsing Table ${tableToCollapse.table_number}`);
                    
          const playersToMove = await db.query(
            'SELECT player_id, id as seat_id FROM seats WHERE table_id = $1 AND player_id IS NOT NULL', 
            [tableToCollapse.id]
          );
                    
          for (const p of playersToMove.rows) {
            const targetSeat = await db.query(`
                            SELECT s.id FROM seats s
                            JOIN tournament_tables tt ON s.table_id = tt.id
                            WHERE tt.tournament_id = $1 AND tt.id != $2 AND s.player_id IS NULL
                            LIMIT 1`, [tournamentId, tableToCollapse.id]);

            if (targetSeat.rows.length > 0) {
              await movePlayer(p.player_id, tournamentId, p.seat_id, targetSeat.rows[0].id);
            }
          }
          await db.query('DELETE FROM seats WHERE table_id = $1', [tableToCollapse.id]);
          await db.query('DELETE FROM tournament_tables WHERE id = $1', [tableToCollapse.id]);
                    
          await lock.release();
                    
          return performTournamentRebalance(tournamentId); 
        }

        // ÉQUILIBRAGE
        const sorted = [...tableData].sort((a, b) => b.player_count - a.player_count);
        const targetTable = sorted[0]; 
        const sourceTable = sorted[sorted.length - 1]; 

        if (targetTable.player_count - sourceTable.player_count > 1) {
          console.log(`Rebalancing: Table ${targetTable.table_number} -> ${sourceTable.table_number}`);
                    
          const mover = await db.query(
            'SELECT player_id, id as seat_id FROM seats WHERE table_id = $1 AND player_id IS NOT NULL LIMIT 1', 
            [targetTable.id]
          );

          const destination = await db.query(
            'SELECT id FROM seats WHERE table_id = $1 AND player_id IS NULL LIMIT 1', 
            [sourceTable.id]
          );

          if (mover.rows.length > 0 && destination.rows.length > 0) {
            await movePlayer(mover.rows[0].player_id, tournamentId, mover.rows[0].seat_id, destination.rows[0].id);
          }
        }
      } finally {
        if (lock) await lock.release();
      }
    } catch (error) {
      if (error.name === 'LockError') {
        console.log(`Rebalance busy for ${tournamentId}, skipping...`);
        return;
      }
      console.error("Rebalance Error:", error);
    }
  };

  // récupère joueur éliminé donc update compte
  amqpChannel.consume(queue, async (msg) => {
    if (msg) {
      const event = JSON.parse(msg.content.toString());
      if (event.type === 'PLAYER_ELIMINATED') {
        await performTournamentRebalance(event.tournamentId);
      }
      amqpChannel.ack(msg);
    }
  });
};

module.exports = startTableService;