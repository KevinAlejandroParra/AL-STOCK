require('dotenv').config();

const express = require('express');
const cors = require('cors');
const pool = require('./config/database');
const supplierRoutes = require('./routes/supplier.routes');
const productRoutes = require('./routes/product.routes');
const movementRoutes = require('./routes/movement.routes');
const locationRoutes = require('./routes/location.routes');
const responsibleUserRoutes = require('./routes/responsible_user.routes');

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/suppliers', supplierRoutes);
app.use('/api/products', productRoutes);
app.use('/api/movements', movementRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/responsible-users', responsibleUserRoutes);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');

    res.json({
      success: true,
      message: 'AlStock API y MySQL funcionando correctamente',
    });
  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      success: false,
      message: 'Error de conexión con MySQL',
    });
  }
});

app.get('/api/export', async (req, res) => {
  try {
    // Hoja 1: Inventario completo
    const [products] = await pool.query(`
      SELECT
        p.id            AS 'ID',
        p.barcode       AS 'Código de barras',
        p.supplier_ref  AS 'Referencia proveedor',
        p.name          AS 'Nombre',
        p.description   AS 'Descripción',
        s.name          AS 'Proveedor',
        p.quantity      AS 'Stock actual',
        p.location      AS 'Ubicación',
        CASE p.active WHEN 1 THEN 'Activo' ELSE 'Inactivo' END AS 'Estado',
        p.created_at    AS 'Fecha de registro',
        p.updated_at    AS 'Última actualización'
      FROM products p
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.name ASC
    `);

    // Hoja 2: Historial de movimientos
    const [movements] = await pool.query(`
      SELECT
        m.id              AS 'ID',
        m.created_at      AS 'Fecha',
        m.type            AS 'Tipo',
        p.barcode         AS 'Código producto',
        p.name            AS 'Producto',
        m.quantity        AS 'Cantidad',
        m.previous_quantity AS 'Stock anterior',
        m.new_quantity    AS 'Stock resultante',
        l.name            AS 'Destino / Origen',
        r.name            AS 'Responsable',
        m.notes           AS 'Notas'
      FROM inventory_movements m
      JOIN products p ON p.id = m.product_id
      LEFT JOIN locations l ON l.id = m.location_id
      LEFT JOIN responsible_users r ON r.id = m.responsible_user_id
      ORDER BY m.created_at DESC
    `);

    // Hoja 3: Proveedores
    const [suppliers] = await pool.query(`
      SELECT
        id            AS 'ID',
        name          AS 'Nombre',
        created_at    AS 'Fecha de registro'
      FROM suppliers
      ORDER BY name ASC
    `);

    return res.json({
      success: true,
      data: { products, movements, suppliers },
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({
      success: false,
      message: 'Error al generar la exportación',
    });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const [[products]]  = await pool.query(
      'SELECT COUNT(*) AS total FROM products WHERE active = 1'
    );
    const [[suppliers]] = await pool.query(
      'SELECT COUNT(*) AS total FROM suppliers'
    );
    const [[movements]] = await pool.query(
      'SELECT COUNT(*) AS total FROM inventory_movements'
    );
    const [[monthMov]]  = await pool.query(
      `SELECT COUNT(*) AS total FROM inventory_movements
       WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')`
    );
    const [lastMovements] = await pool.query(
      `SELECT
         m.id, m.type, m.quantity, m.new_quantity, m.created_at,
         p.name AS product_name, p.barcode
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       ORDER BY m.created_at DESC
       LIMIT 5`
    );

    return res.json({
      success: true,
      data: {
      products:       Number(products.total),
      suppliers:      Number(suppliers.total),
      movements:      Number(movements.total),
      monthMovements: Number(monthMov.total),
      lastMovements,
      },
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas',
    });
  }
});

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'El cuerpo de la petición no es un JSON válido',
    });
  }

  console.error(err.message);

  return res.status(500).json({
    success: false,
    message: 'Error interno del servidor',
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`AlStock API disponible en el puerto ${PORT}`);
});
