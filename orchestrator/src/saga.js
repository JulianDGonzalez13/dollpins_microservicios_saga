const axios = require('axios');

const MS_INVENTARIO    = process.env.MS_INVENTARIO_URL    || 'http://localhost:8081';
const MS_ORDENES       = process.env.MS_ORDENES_URL       || 'http://localhost:8082';
const MS_NOTIFICACIONES = process.env.MS_NOTIFICACIONES_URL || 'http://localhost:8083';

// Helper de log
function logPaso(sagaId, paso, estado, detalle = '') {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [SAGA ${sagaId}] [${paso}] ${estado}${detalle ? ' = ' + detalle : ''}`);
}

// Registrar paso en el log centralizado
async function registrarLog(sagaId, paso, accion, resultado, detalle) {
  try {
    await axios.post(`${MS_NOTIFICACIONES}/api/notificaciones/saga-log`, {
      sagaId, paso, accion, resultado, detalle
    });
  } catch (err) {
    console.warn(`[SAGA ${sagaId}] No se pudo registrar log del paso ${paso}:`, err.message);
  }
}


async function ejecutarSaga(sagaId, datosCompra) {
  const { productoId, cantidad, precioUnitario,
          clienteNombre, clienteEmail, canalVenta } = datosCompra;

  const total = cantidad * precioUnitario;
  let pasoAlcanzado = 0;

  logPaso(sagaId, 'INICIO', 'COMENZANDO', `Cliente: ${clienteEmail}, Producto: ${productoId}, Qty: ${cantidad}`);

  // primer paso
  logPaso(sagaId, 'PASO_1_RESERVAR', 'EJECUTANDO');
  let reservaData;
  try {
    const resp = await axios.post(`${MS_INVENTARIO}/api/inventario/reservar`, {
      sagaId, productoId, cantidad
    });
    reservaData = resp.data;
    pasoAlcanzado = 1;
    await registrarLog(sagaId, 'RESERVAR_STOCK', 'EJECUTAR', 'OK',
      `Reserva #${reservaData.reservaId} - Stock restante: ${reservaData.stockRestante}`);
    logPaso(sagaId, 'PASO_1_RESERVAR', 'OK', `Reserva: ${reservaData.reservaId}`);
  } catch (err) {
    const detalle = err.response?.data?.error || err.message;
    await registrarLog(sagaId, 'RESERVAR_STOCK', 'EJECUTAR', 'ERROR', detalle);
    logPaso(sagaId, 'PASO_1_RESERVAR', 'FALLIDO', detalle);
    return {
      exito: false,
      sagaId,
      paso: 'RESERVAR_STOCK',
      error: detalle,
      compensaciones: []
    };
  }

  // segundo paso
  logPaso(sagaId, 'PASO_2_ORDEN', 'EJECUTANDO');
  let ordenData;
  try {
    const resp = await axios.post(`${MS_ORDENES}/api/ordenes/crear`, {
      sagaId, clienteNombre, clienteEmail,
      productoId, cantidad, total, canalVenta
    });
    ordenData = resp.data;
    pasoAlcanzado = 2;
    await registrarLog(sagaId, 'CREAR_ORDEN', 'EJECUTAR', 'OK',
      `Orden #${ordenData.id} creada`);
    logPaso(sagaId, 'PASO_2_ORDEN', 'OK', `Orden: ${ordenData.id}`);
  } catch (err) {
    const detalle = err.response?.data?.error || err.message;
    await registrarLog(sagaId, 'CREAR_ORDEN', 'EJECUTAR', 'ERROR', detalle);
    logPaso(sagaId, 'PASO_2_ORDEN', 'FALLIDO', detalle);

    // COMPENSACIÓN PASO 1: Liberar stock
    await compensarPaso1(sagaId, clienteNombre, clienteEmail, detalle);

    return {
      exito: false,
      sagaId,
      paso: 'CREAR_ORDEN',
      error: detalle,
      compensaciones: ['LIBERAR_STOCK']
    };
  }

  // tercer paso
  logPaso(sagaId, 'PASO_3_CONFIRMAR', 'EJECUTANDO');
  try {
    await axios.post(`${MS_ORDENES}/api/ordenes/confirmar`, { sagaId });
    pasoAlcanzado = 3;
    await registrarLog(sagaId, 'CONFIRMAR_ORDEN', 'EJECUTAR', 'OK', 'Orden confirmada');
    logPaso(sagaId, 'PASO_3_CONFIRMAR', 'OK');
  } catch (err) {
    const detalle = err.response?.data?.error || err.message;
    await registrarLog(sagaId, 'CONFIRMAR_ORDEN', 'EJECUTAR', 'ERROR', detalle);
    logPaso(sagaId, 'PASO_3_CONFIRMAR', 'FALLIDO', detalle);

    // COMPENSACIONES PASO 2 Y 1: Cancelar orden + Liberar stock
    const comps = await compensarPasos2y1(sagaId, clienteNombre, clienteEmail, detalle);

    return {
      exito: false,
      sagaId,
      paso: 'CONFIRMAR_ORDEN',
      error: detalle,
      compensaciones: comps
    };
  }

  // cuarto paso
  logPaso(sagaId, 'PASO_4_NOTIFICAR', 'EJECUTANDO');
  try {
    await axios.post(`${MS_NOTIFICACIONES}/api/notificaciones/compra-exitosa`, {
      sagaId,
      destinatario: clienteEmail,
      clienteNombre,
      productoNombre: reservaData.nombreProducto,
      cantidad,
      total
    });
    logPaso(sagaId, 'PASO_4_NOTIFICAR', 'OK');
  } catch (err) {
    logPaso(sagaId, 'PASO_4_NOTIFICAR', 'ADVERTENCIA', err.message);
  }

  logPaso(sagaId, 'FIN', 'SAGA_COMPLETADA', `Total: $${total}`);

  return {
    exito: true,
    sagaId,
    orden: ordenData,
    reserva: reservaData,
    total,
    mensaje: 'Compra realizada exitosamente'
  };
}

//Funcion de compensacion paso 1
async function compensarPaso1(sagaId, clienteNombre, clienteEmail, motivo) {
  logPaso(sagaId, 'COMP_LIBERAR_STOCK', 'EJECUTANDO');
  try {
    await axios.post(`${MS_INVENTARIO}/api/inventario/liberar`, { sagaId, motivo });
    await registrarLog(sagaId, 'RESERVAR_STOCK', 'COMPENSAR', 'OK', 'Stock liberado');
    logPaso(sagaId, 'COMP_LIBERAR_STOCK', 'OK');
  } catch (err) {
    await registrarLog(sagaId, 'RESERVAR_STOCK', 'COMPENSAR', 'ERROR', err.message);
    logPaso(sagaId, 'COMP_LIBERAR_STOCK', 'ERROR', err.message);
  }
  await notificarFallo(sagaId, clienteEmail, clienteNombre, motivo);
}

//Funcion de compensacion paso 2 y 1
async function compensarPasos2y1(sagaId, clienteNombre, clienteEmail, motivo) {
  const compensaciones = [];

  logPaso(sagaId, 'COMP_CANCELAR_ORDEN', 'EJECUTANDO');
  try {
    await axios.post(`${MS_ORDENES}/api/ordenes/cancelar`, { sagaId, motivo });
    await registrarLog(sagaId, 'CREAR_ORDEN', 'COMPENSAR', 'OK', 'Orden cancelada');
    logPaso(sagaId, 'COMP_CANCELAR_ORDEN', 'OK');
    compensaciones.push('CANCELAR_ORDEN');
  } catch (err) {
    await registrarLog(sagaId, 'CREAR_ORDEN', 'COMPENSAR', 'ERROR', err.message);
    logPaso(sagaId, 'COMP_CANCELAR_ORDEN', 'ERROR', err.message);
  }

  logPaso(sagaId, 'COMP_LIBERAR_STOCK', 'EJECUTANDO');
  try {
    await axios.post(`${MS_INVENTARIO}/api/inventario/liberar`, { sagaId, motivo });
    await registrarLog(sagaId, 'RESERVAR_STOCK', 'COMPENSAR', 'OK', 'Stock liberado');
    logPaso(sagaId, 'COMP_LIBERAR_STOCK', 'OK');
    compensaciones.push('LIBERAR_STOCK');
  } catch (err) {
    await registrarLog(sagaId, 'RESERVAR_STOCK', 'COMPENSAR', 'ERROR', err.message);
    logPaso(sagaId, 'COMP_LIBERAR_STOCK', 'ERROR', err.message);
  }

  await notificarFallo(sagaId, clienteEmail, clienteNombre, motivo);
  compensaciones.push('NOTIFICAR_FALLO');

  return compensaciones;
}

async function notificarFallo(sagaId, destinatario, clienteNombre, motivoFallo) {
  try {
    await axios.post(`${MS_NOTIFICACIONES}/api/notificaciones/compra-fallida`, {
      sagaId, destinatario, clienteNombre, motivoFallo
    });
    logPaso(sagaId, 'COMP_NOTIFICAR_FALLO', 'OK');
  } catch (err) {
    logPaso(sagaId, 'COMP_NOTIFICAR_FALLO', 'ERROR', err.message);
  }
}

module.exports = { ejecutarSaga };
