const pool = require('../config/database');

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

async function listLocations(req, res) {
  try {
    const [rows] = await pool.query('SELECT id, name FROM locations ORDER BY name ASC');
    return res.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al listar las ubicaciones');
  }
}

async function createLocation(req, res) {
  const { name } = req.body;
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return sendError(res, 400, 'El nombre de la ubicación es obligatorio');
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO locations (name) VALUES (?)',
      [name.trim()]
    );
    const [rows] = await pool.query('SELECT * FROM locations WHERE id = ?', [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Ubicación creada correctamente',
      data: rows[0],
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'Ya existe una ubicación con ese nombre');
    }
    console.error(error.message);
    return sendError(res, 500, 'Error al crear la ubicación');
  }
}

module.exports = {
  listLocations,
  createLocation,
};
