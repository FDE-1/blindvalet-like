const express = require('express');
const { initInfrastructure } = require('@packages/common');
const cors = require('cors'); 

const authService = require('./auth-service/auth');
const playerService = require('./player-service/player');
const clockService = require('./clock-service/clock');
const tableService = require('./table-service/table');
const tournamentService = require('./tournoi-service/tournoi');

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
async function bootstrap() {
  const app = express();
  app.use(express.json());
  app.use(cors());

  const infra = await initInfrastructure();

  authService(app, infra.db);
  playerService(app, infra.db, infra.amqpChannel, infra.valkey, infra.redlock);
  clockService(app, infra.db, infra.valkey, infra.redlock, infra.amqpChannel);
  tableService(app, infra.db, infra.amqpChannel, infra.valkey, infra.redlock);
  tournamentService(app, infra.db, infra.valkey, infra.redlock);

  app.listen(3000, () => {
    console.log('Monorepo Poker System running on port 3000');
  });
}

bootstrap().catch(console.error);