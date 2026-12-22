const pool = require('../config/database');

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

async function listResponsibleUsers(req, res) {
  try {
    const [rows] = await pool.query('SELECT id, name FROM responsible_users ORDER BY name ASC');
    return res.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al listar los usuarios responsables');
  }
}

async function createResponsibleUser(req, res) {
  const { name } = req.body;
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return sendError(res, 400, 'El nombre del usuario es obligatorio');
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO responsible_users (name) VALUES (?)',
      [name.trim()]
    );
    const [rows] = await pool.query('SELECT * FROM responsible_users WHERE id = ?', [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Usuario responsable creado correctamente',
      data: rows[0],
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'Ya existe un usuario responsable con ese nombre');
    }
    console.error(error.message);
    return sendError(res, 500, 'Error al crear el usuario responsable');
  }
}

module.exports = {
  listResponsibleUsers,
  createResponsibleUser,
};
