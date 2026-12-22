const pool = require('../config/database');

/* ── Helpers compartidos ─────────────────────────────────────── */

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function parsePositiveInt(value) {
  if (!/^\d+$/.test(String(value))) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parsePositiveDecimal(value) {
  if (value === undefined || value === null || value === '') {
    return { error: 'La cantidad es obligatoria' };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return { error: 'La cantidad debe ser un número mayor a cero' };
  }
  if (num > 9999999999.99) {
    return { error: 'La cantidad supera el máximo permitido' };
  }
  return { value: num };
}

function optionalString(value, field, maxLength) {
  if (value === undefined || value === null || value === '') return { value: null };
  if (typeof value !== 'string') return { error: `${field} debe ser texto` };
  const trimmed = value.trim();
  if (!trimmed) return { value: null };
  if (trimmed.length > maxLength) {
    return { error: `${field} no puede superar ${maxLength} caracteres` };
  }
  return { value: trimmed };
}

const VALID_TYPES = ['entrada', 'salida', 'ajuste'];

/* ── Validación del payload de creación ─────────────────────── */

function validateMovementPayload(body) {
  // product_id
  const productId = parsePositiveInt(body?.product_id);
  if (!productId) return { error: 'El ID del producto no es válido' };

  // type
  if (!VALID_TYPES.includes(body?.type)) {
    return { error: `El tipo debe ser: ${VALID_TYPES.join(', ')}` };
  }

  // quantity
  const quantity = parsePositiveDecimal(body?.quantity);
  if (quantity.error) return quantity;

  // location_id (Reemplaza destination)
  const locationId = parsePositiveInt(body?.location_id);
  if (body?.location_id && !locationId) return { error: 'El ID de la ubicación no es válido' };

  // responsible_user_id (Reemplaza responsible)
  const responsibleUserId = parsePositiveInt(body?.responsible_user_id);
  if (body?.responsible_user_id && !responsibleUserId) return { error: 'El ID del usuario responsable no es válido' };

  const notes = optionalString(body?.notes, 'Las notas', 255);
  if (notes.error) return notes;

  return {
    value: {
      product_id:  productId,
      type:        body.type,
      quantity:    quantity.value,
      location_id: locationId,
      responsible_user_id: responsibleUserId,
      notes:       notes.value,
    },
  };
}

/* ── POST /api/movements ─────────────────────────────────────── */

async function createMovement(req, res) {
  const validated = validateMovementPayload(req.body);
  if (validated.error) return sendError(res, 400, validated.error);

  const { product_id, type, quantity, location_id, responsible_user_id, notes } = validated.value;

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT id, quantity, active FROM products WHERE id = ? FOR UPDATE',
      [product_id]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return sendError(res, 404, 'Producto no encontrado');
    }

    const product = rows[0];

    if (Number(product.active) === 0) {
      await conn.rollback();
      return sendError(res, 409, 'No se puede registrar un movimiento en un producto desactivado');
    }

    const previousQty = Number(product.quantity);
    let newQty;

    if (type === 'entrada') {
      newQty = previousQty + quantity;
    } else if (type === 'salida') {
      if (quantity > previousQty) {
        await conn.rollback();
        return sendError(
          res,
          409,
          `Stock insuficiente. Existencia actual: ${previousQty}, cantidad solicitada: ${quantity}`
        );
      }
      newQty = previousQty - quantity;
    } else {
      // ajuste: el campo quantity representa la nueva existencia absoluta
      newQty = quantity;
    }

    await conn.query(
      'UPDATE products SET quantity = ? WHERE id = ?',
      [newQty, product_id]
    );

    const [result] = await conn.query(
      `INSERT INTO inventory_movements
         (product_id, type, quantity, previous_quantity, new_quantity, location_id, responsible_user_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        product_id,
        type,
        type === 'ajuste' ? Math.abs(newQty - previousQty) || quantity : quantity,
        previousQty,
        newQty,
        location_id,
        responsible_user_id,
        notes,
      ]
    );

    await conn.commit();

    const [movement] = await conn.query(
      `SELECT
         m.id, m.product_id, p.barcode, p.name AS product_name,
         m.type, m.quantity, m.previous_quantity, m.new_quantity,
         m.location_id, m.responsible_user_id, m.notes, m.created_at
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       WHERE m.id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Movimiento registrado correctamente',
      data: movement[0],
    });
  } catch (error) {
    await conn.rollback();
    console.error(error.message);
    return sendError(res, 500, 'Error al registrar el movimiento');
  } finally {
    conn.release();
  }
}

/* ── GET /api/movements ──────────────────────────────────────── */

async function listMovements(req, res) {
  const { product_id, type, limit, offset } = req.query;

  const filters = [];
  const params = [];

  if (product_id !== undefined && product_id !== '') {
    const pid = parsePositiveInt(product_id);
    if (!pid) return sendError(res, 400, 'El ID del producto no es válido');
    filters.push('m.product_id = ?');
    params.push(pid);
  }

  if (type !== undefined && type !== '') {
    if (!VALID_TYPES.includes(type)) {
      return sendError(res, 400, `El tipo debe ser: ${VALID_TYPES.join(', ')}`);
    }
    filters.push('m.type = ?');
    params.push(type);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  const parsedLimit  = Math.min(Math.max(parsePositiveInt(limit)  ?? 50, 1), 200);
  const parsedOffset = Math.max(parsePositiveInt(offset) ?? 0,  0);

  try {
    const [rows] = await pool.query(
      `SELECT
         m.id, m.product_id, p.barcode, p.name AS product_name,
         m.type, m.quantity, m.previous_quantity, m.new_quantity,
         m.location_id, m.responsible_user_id, m.notes, m.created_at,
         l.name AS location_name,
         r.name AS responsible_user_name
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN locations l ON l.id = m.location_id
       LEFT JOIN responsible_users r ON r.id = m.responsible_user_id
       ${where}
       ORDER BY m.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parsedLimit, parsedOffset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM inventory_movements m ${where}`,
      params
    );

    return res.json({
      success: true,
      data: rows,
      meta: {
        total,
        limit:  parsedLimit,
        offset: parsedOffset,
      },
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al listar los movimientos');
  }
}

async function getMovementById(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return sendError(res, 400, 'El ID del movimiento no es válido');

  try {
    const [rows] = await pool.query(
      `SELECT
         m.id, m.product_id, p.barcode, p.name AS product_name,
         m.type, m.quantity, m.previous_quantity, m.new_quantity,
         m.location_id, m.responsible_user_id, m.notes, m.created_at,
         l.name AS location_name,
         r.name AS responsible_user_name
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN locations l ON l.id = m.location_id
       LEFT JOIN responsible_users r ON r.id = m.responsible_user_id
       WHERE m.id = ?`,
      [id]
    );

    if (rows.length === 0) return sendError(res, 404, 'Movimiento no encontrado');

    return res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al consultar el movimiento');
  }
}

module.exports = { createMovement, listMovements, getMovementById };
