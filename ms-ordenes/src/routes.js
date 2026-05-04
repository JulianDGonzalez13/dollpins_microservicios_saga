const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('./db');

const router = express.Router();

// Health check
router.get('/health', (req, res) => {
  res.json({ servicio: 'ms-ordenes', estado: 'UP', tecnologia: 'Node.js + Express' });
});

// Listar todas las órdenes
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM ordenes ORDER BY creado_en DESC LIMIT 50'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[ms-ordenes] Error al listar órdenes:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// SAGA - Paso 2: Crear orden
router.post('/crear', [
  body('sagaId').notEmpty().withMessage('sagaId es requerido'),
  body('clienteNombre').notEmpty().withMessage('clienteNombre es requerido'),
  body('clienteEmail').isEmail().withMessage('clienteEmail inválido'),
  body('productoId').isInt({ min: 1 }).withMessage('productoId debe ser entero positivo'),
  body('cantidad').isInt({ min: 1 }).withMessage('cantidad debe ser al menos 1'),
  body('total').isFloat({ min: 0 }).withMessage('total debe ser un número positivo'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errores: errors.array() });
  }

  const { sagaId, clienteNombre, clienteEmail, productoId, cantidad, total, canalVenta } = req.body;

  console.log(`[SAGA ${sagaId}] Creando orden para cliente: ${clienteEmail}`);

  try {
    const exists = await pool.query(
      'SELECT * FROM ordenes WHERE saga_id = $1', [sagaId]
    );
    if (exists.rows.length > 0) {
      console.warn(`[SAGA ${sagaId}] Orden ya existente`);
      return res.json({
        ...exists.rows[0],
        mensaje: 'Orden ya existente'
      });
    }

    const result = await pool.query(`
      INSERT INTO ordenes
        (saga_id, cliente_nombre, cliente_email, producto_id, cantidad, total, estado, canal_venta)
      VALUES ($1, $2, $3, $4, $5, $6, 'PENDIENTE', $7)
      RETURNING *
    `, [sagaId, clienteNombre, clienteEmail, productoId, cantidad, total, canalVenta || 'web']);

    const orden = result.rows[0];
    console.log(`[SAGA ${sagaId}] Orden creada con ID: ${orden.id}`);

    res.status(201).json({
      ...orden,
      mensaje: 'Orden creada correctamente'
    });
  } catch (err) {
    console.error(`[SAGA ${sagaId}] Error al crear orden:`, err.message);
    res.status(500).json({ error: 'Error al crear la orden', sagaId });
  }
});

// Compensación: Cancelar orden
router.post('/cancelar', [
  body('sagaId').notEmpty().withMessage('sagaId es requerido'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errores: errors.array() });
  }

  const { sagaId, motivo } = req.body;

  console.warn(`[SAGA ${sagaId}] Compensación: cancelando orden. Motivo: ${motivo}`);

  try {
    const result = await pool.query(`
      UPDATE ordenes
      SET estado = 'CANCELADA', actualizado_en = NOW()
      WHERE saga_id = $1 AND estado = 'CONFIRMADA'
      RETURNING *
    `, [sagaId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'No se encontró orden pendiente para cancelar',
        sagaId
      });
    }

    const orden = result.rows[0];
    console.log(`[SAGA ${sagaId}] Orden cancelada (compensación aplicada)`);

    res.json({
      ...orden,
      mensaje: 'Orden cancelada (compensación aplicada)'
    });
  } catch (err) {
    console.error(`[SAGA ${sagaId}] Error al cancelar orden:`, err.message);
    res.status(500).json({ error: 'Error al cancelar la orden', sagaId });
  }
});

// Confirmar orden
router.post('/confirmar', [
  body('sagaId').notEmpty(),
], async (req, res) => {
  const { sagaId } = req.body;
  try {
    const result = await pool.query(`
      UPDATE ordenes
      SET estado = 'CONFIRMADA', actualizado_en = NOW()
      WHERE saga_id = $1 AND estado = 'PENDIENTE'
      RETURNING *
    `, [sagaId]);

    throw new Error("Prueba compensacion final");
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Orden no encontrada o ya confirmada', sagaId });
    }

    res.json({ ...result.rows[0], mensaje: 'Orden confirmada exitosamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
