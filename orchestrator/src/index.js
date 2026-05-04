const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { body, validationResult } = require('express-validator');
const axios = require('axios');
const { ejecutarSaga } = require('./saga');

const app = express();
app.use(express.json());

const MS_INVENTARIO     = process.env.MS_INVENTARIO_URL     || 'http://localhost:8081';
const MS_ORDENES        = process.env.MS_ORDENES_URL        || 'http://localhost:8082';
const MS_NOTIFICACIONES = process.env.MS_NOTIFICACIONES_URL || 'http://localhost:8083';

// ── Health check general ────────────────────────────────────────────────────
app.get('/health', async (req, res) => {
  const checks = await Promise.allSettled([
    axios.get(`${MS_INVENTARIO}/api/inventario/health`),
    axios.get(`${MS_ORDENES}/api/ordenes/health`),
    axios.get(`${MS_NOTIFICACIONES}/api/notificaciones/health`),
  ]);

  const servicios = {
    'ms-inventario':     checks[0].status === 'fulfilled' ? 'UP' : 'DOWN',
    'ms-ordenes':        checks[1].status === 'fulfilled' ? 'UP' : 'DOWN',
    'ms-notificaciones': checks[2].status === 'fulfilled' ? 'UP' : 'DOWN',
  };

  const todoUp = Object.values(servicios).every(s => s === 'UP');

  res.status(todoUp ? 200 : 207).json({
    orquestador: 'UP',
    servicios,
    timestamp: new Date().toISOString()
  });
});

// Listar productos disponibles
app.get('/api/productos', async (req, res) => {
  try {
    const resp = await axios.get(`${MS_INVENTARIO}/api/inventario/productos`);
    res.json(resp.data);
  } catch (err) {
    res.status(502).json({ error: 'No se pudo conectar con ms-inventario' });
  }
});

// Listar órdenes
app.get('/api/ordenes', async (req, res) => {
  try {
    const resp = await axios.get(`${MS_ORDENES}/api/ordenes`);
    res.json(resp.data);
  } catch (err) {
    res.status(502).json({ error: 'No se pudo conectar con ms-ordenes' });
  }
});

// Listar notificaciones
app.get('/api/notificaciones', async (req, res) => {
  try {
    const resp = await axios.get(`${MS_NOTIFICACIONES}/api/notificaciones`);
    res.json(resp.data);
  } catch (err) {
    res.status(502).json({ error: 'No se pudo conectar con ms-notificaciones' });
  }
});

// Listar logs de saga
app.get('/api/saga-log', async (req, res) => {
  try {
    const resp = await axios.get(`${MS_NOTIFICACIONES}/api/notificaciones/saga-log`);
    res.json(resp.data);
  } catch (err) {
    res.status(502).json({ error: 'No se pudo obtener el saga log' });
  }
});

// Función que dispara el proceso de compra
app.post('/api/comprar', [
  body('productoId').isInt({ min: 1 }).withMessage('productoId debe ser entero positivo'),
  body('cantidad').isInt({ min: 1 }).withMessage('cantidad debe ser al menos 1'),
  body('precioUnitario').isFloat({ min: 0 }).withMessage('precioUnitario inválido'),
  body('clienteNombre').notEmpty().withMessage('clienteNombre es requerido'),
  body('clienteEmail').isEmail().withMessage('clienteEmail inválido'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errores: errors.array() });
  }

  const sagaId = `SAGA-${uuidv4()}`;

  console.log(`\n${'='.repeat(60)}`);
  console.log(`  NUEVA SAGA INICIADA: ${sagaId}`);
  console.log(`${'='.repeat(60)}`);

  try {
    const resultado = await ejecutarSaga(sagaId, req.body);

    console.log(`${'='.repeat(60)}`);
    console.log(`  SAGA ${resultado.exito ? 'COMPLETADA' : 'FALLIDA'}: ${sagaId}`);
    console.log(`${'='.repeat(60)}\n`);

    if (resultado.exito) {
      return res.status(201).json(resultado);
    } else {
      return res.status(422).json(resultado);
    }
  } catch (err) {
    console.error(`[SAGA ${sagaId}] Error no controlado:`, err.message);
    return res.status(500).json({
      exito: false,
      sagaId,
      error: 'Error del orquestador',
      detalle: err.message
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n[Orquestador Saga] Dollpins ejecutándose en puerto ${PORT}`);
  console.log(`  POST /api/comprar        → Iniciar compra (Saga)`);
  console.log(`  GET  /api/productos      → Ver productos disponibles`);
  console.log(`  GET  /api/ordenes        → Ver órdenes`);
  console.log(`  GET  /api/notificaciones → Ver notificaciones`);
  console.log(`  GET  /api/saga-log       → Ver log de transacciones`);
  console.log(`  GET  /health             → Estado de todos los servicios\n`);
});
