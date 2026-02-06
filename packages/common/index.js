const { Client } = require('pg');
const Redis = require('ioredis');
const amqp = require('amqplib');
const Redlock = require('redlock').default || require('redlock').Redlock;

const initInfrastructure = async () => {
    //DB Config
    const dbConfig = {
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        database: process.env.DB_NAME,
    };

    console.log('--- Attempting Connection ---');
    console.log({ ...dbConfig, password: '****' });
    
    const db = new Client(dbConfig);
    await db.connect();

    await db.query(`
        CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tournaments (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        blinds JSONB,
        state TEXT DEFAULT 'not_started',
        created_by INTEGER REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS players (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL,
        chips BIGINT DEFAULT 0,
        is_eliminated BOOLEAN DEFAULT false,
        tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS tournament_tables (
        id SERIAL PRIMARY KEY,
        tournament_id INTEGER REFERENCES tournaments(id),
        table_number INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS seats (
        id SERIAL PRIMARY KEY,
        table_id INTEGER REFERENCES tournament_tables(id),
        player_id INTEGER REFERENCES players(id),
        seat_number INTEGER NOT NULL,
        status TEXT DEFAULT 'occupied'
        );
    `);

    // Distributed locking
    const valkey = new Redis(process.env.VALKEY_URL || 'redis://localhost:6379');

    const redlock = new Redlock([valkey], {
        driftFactor: 0.01,
        retryCount: 0,
        retryDelay: 200,
        retryJitter: 200,
    });

    // RabbitMQ
    const rabbitConn = await amqp.connect(
        process.env.RABBIT_URL || 'amqp://localhost'
    );
    const amqpChannel = await rabbitConn.createChannel();

    return { db, valkey, redlock, amqpChannel };
};

module.exports = { initInfrastructure };