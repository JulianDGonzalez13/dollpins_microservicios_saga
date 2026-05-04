const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5434'),
  database: process.env.DB_NAME     || 'db_ordenes',
  user:     process.env.DB_USER     || 'dollpins',
  password: process.env.DB_PASSWORD || 'dollpins123',
});

pool.on('connect', () => {
  console.log('[ms-ordenes] Conectado a PostgreSQL');
});

pool.on('error', (err) => {
  console.error('[ms-ordenes] Error en pool de BD:', err.message);
});

module.exports = pool;
