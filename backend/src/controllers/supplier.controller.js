const pool = require('../config/database');

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function parseSupplierId(value) {
  if (!/^\d+$/.test(String(value))) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validateName(name) {
  if (typeof name !== 'string') {
    return { error: 'El nombre del proveedor es obligatorio' };
  }
  const trimmed = name.trim();
  if (!trimmed) return { error: 'El nombre del proveedor no puede estar vacío' };
  if (trimmed.length > 150) {
    return { error: 'El nombre del proveedor no puede superar 150 caracteres' };
  }
  return { value: trimmed };
}

/* ── GET / ─────────────────────────────────────────────────── */
async function listSuppliers(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, created_at FROM suppliers ORDER BY name ASC'
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al listar los proveedores');
  }
}

/* ── GET /:id ──────────────────────────────────────────────── */
async function getSupplierById(req, res) {
  const id = parseSupplierId(req.params.id);
  if (!id) return sendError(res, 400, 'El ID del proveedor no es válido');

  try {
    const [rows] = await pool.query(
      'SELECT id, name, created_at FROM suppliers WHERE id = ?',
      [id]
    );
    if (rows.length === 0) return sendError(res, 404, 'Proveedor no encontrado');
    return res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al consultar el proveedor');
  }
}

/* ── POST / ────────────────────────────────────────────────── */
async function createSupplier(req, res) {
  const validated = validateName(req.body?.name);
  if (validated.error) return sendError(res, 400, validated.error);

  try {
    const [result] = await pool.query(
      'INSERT INTO suppliers (name) VALUES (?)',
      [validated.value]
    );
    const [rows] = await pool.query(
      'SELECT id, name, created_at FROM suppliers WHERE id = ?',
      [result.insertId]
    );
    return res.status(201).json({
      success: true,
      message: 'Proveedor registrado correctamente',
      data: rows[0],
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'Ya existe un proveedor con ese nombre');
    }
    console.error(error.message);
    return sendError(res, 500, 'Error al registrar el proveedor');
  }
}

/* ── PUT /:id ──────────────────────────────────────────────── */
async function updateSupplier(req, res) {
  const id = parseSupplierId(req.params.id);
  if (!id) return sendError(res, 400, 'El ID del proveedor no es válido');

  const validated = validateName(req.body?.name);
  if (validated.error) return sendError(res, 400, validated.error);

  try {
    const [existing] = await pool.query(
      'SELECT id FROM suppliers WHERE id = ?', [id]
    );
    if (existing.length === 0) return sendError(res, 404, 'Proveedor no encontrado');

    await pool.query(
      'UPDATE suppliers SET name = ? WHERE id = ?',
      [validated.value, id]
    );

    const [rows] = await pool.query(
      'SELECT id, name, created_at FROM suppliers WHERE id = ?', [id]
    );
    return res.json({
      success: true,
      message: 'Proveedor actualizado correctamente',
      data: rows[0],
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'Ya existe un proveedor con ese nombre');
    }
    console.error(error.message);
    return sendError(res, 500, 'Error al actualizar el proveedor');
  }
}

/* ── DELETE /:id ───────────────────────────────────────────── */
async function deleteSupplier(req, res) {
  const id = parseSupplierId(req.params.id);
  if (!id) return sendError(res, 400, 'El ID del proveedor no es válido');

  try {
    const [existing] = await pool.query(
      'SELECT id FROM suppliers WHERE id = ?', [id]
    );
    if (existing.length === 0) return sendError(res, 404, 'Proveedor no encontrado');

    // Verificar si tiene productos asociados
    const [[{ total }]] = await pool.query(
      'SELECT COUNT(*) AS total FROM products WHERE supplier_id = ?', [id]
    );
    if (Number(total) > 0) {
      return sendError(
        res, 409,
        `No se puede eliminar: tiene ${total} ${Number(total) === 1 ? 'producto asociado' : 'productos asociados'}. Reasigna o desactiva los productos primero.`
      );
    }

    await pool.query('DELETE FROM suppliers WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: 'Proveedor eliminado correctamente',
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al eliminar el proveedor');
  }
}

module.exports = {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};
