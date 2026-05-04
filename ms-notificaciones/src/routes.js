const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('./db');

const router = express.Router();

// Health check
router.get('/health', (req, res) => {
  res.json({ servicio: 'ms-notificaciones', estado: 'UP', tecnologia: 'Node.js + Express' });
});

// Listar notificaciones
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notificaciones ORDER BY creado_en DESC LIMIT 50'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Listar logs de saga
router.get('/saga-log', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM saga_log ORDER BY creado_en DESC LIMIT 100'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SAGA - Paso 3: Registrar notificación de compra exitosa 
router.post('/compra-exitosa', [
  body('sagaId').notEmpty(),
  body('destinatario').isEmail(),
  body('clienteNombre').notEmpty(),
  body('productoNombre').notEmpty(),
  body('cantidad').isInt({ min: 1 }),
  body('total').isFloat({ min: 0 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errores: errors.array() });
  }

  const { sagaId, destinatario, clienteNombre, productoNombre, cantidad, total } = req.body;

  console.log(`[SAGA ${sagaId}] Registrando notificación de compra exitosa para: ${destinatario}`);

  const mensaje = `
    ¡Hola ${clienteNombre}! Tu compra en Dollpins fue exitosa.
    Producto: ${productoNombre} x${cantidad}
    Total: $${Number(total).toLocaleString('es-CO')} COP
    Pronto recibirás tu pedido. ¡Gracias por elegirnos!
  `.trim();

  try {
    const result = await pool.query(`
      INSERT INTO notificaciones (saga_id, tipo, destinatario, mensaje, estado)
      VALUES ($1, 'COMPRA_EXITOSA', $2, $3, 'ENVIADA')
      RETURNING *
    `, [sagaId, destinatario, mensaje]);

    await pool.query(`
      INSERT INTO saga_log (saga_id, paso, accion, resultado, detalle)
      VALUES ($1, 'NOTIFICACION', 'EJECUTAR', 'OK', 'Notificación de compra exitosa enviada')
    `, [sagaId]);

    console.log(`[SAGA ${sagaId}] Notificación registrada correctamente`);

    res.status(201).json({
      ...result.rows[0],
      mensaje: 'Notificación de compra exitosa registrada'
    });
  } catch (err) {
    console.error(`[SAGA ${sagaId}] Error al registrar notificación:`, err.message);
    res.status(500).json({ error: err.message, sagaId });
  }
});

// SAGA - Compensación: Notificar fallo de compra
router.post('/compra-fallida', [
  body('sagaId').notEmpty(),
  body('destinatario').isEmail(),
  body('clienteNombre').notEmpty(),
  body('motivoFallo').notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errores: errors.array() });
  }

  const { sagaId, destinatario, clienteNombre, motivoFallo } = req.body;

  console.warn(`[SAGA ${sagaId}] Compensación: notificando fallo de compra a: ${destinatario}`);

  const mensaje = `
    Hola ${clienteNombre}, lamentamos informarte que tu compra en Dollpins no pudo completarse.
    Motivo: ${motivoFallo}
    No se realizó ningún cargo. Por favor intenta de nuevo o contáctanos.
  `.trim();

  try {
    const result = await pool.query(`
      INSERT INTO notificaciones (saga_id, tipo, destinatario, mensaje, estado)
      VALUES ($1, 'COMPRA_FALLIDA', $2, $3, 'ENVIADA')
      RETURNING *
    `, [sagaId, destinatario, mensaje]);

    await pool.query(`
      INSERT INTO saga_log (saga_id, paso, accion, resultado, detalle)
      VALUES ($1, 'NOTIFICACION', 'COMPENSAR', 'OK', $2)
    `, [sagaId, `Compra fallida notificada. Motivo: ${motivoFallo}`]);

    res.json({
      ...result.rows[0],
      mensaje: 'Notificación de fallo registrada (compensación)'
    });
  } catch (err) {
    res.status(500).json({ error: err.message, sagaId });
  }
});

// Registrar paso en saga_log
router.post('/saga-log', [
  body('sagaId').notEmpty(),
  body('paso').notEmpty(),
  body('accion').notEmpty(),
  body('resultado').notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errores: errors.array() });

  const { sagaId, paso, accion, resultado, detalle } = req.body;
  try {
    const result = await pool.query(`
      INSERT INTO saga_log (saga_id, paso, accion, resultado, detalle)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [sagaId, paso, accion, resultado, detalle || null]);

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
