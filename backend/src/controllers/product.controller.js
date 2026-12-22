const pool = require('../config/database');

const PRODUCT_SELECT = `
  SELECT
    p.id,
    p.barcode,
    p.supplier_ref,
    p.name,
    p.description,
    p.supplier_id,
    s.name AS supplier_name,
    p.quantity,
    p.location,
    p.image,
    p.active,
    p.created_at,
    p.updated_at
  FROM products p
  LEFT JOIN suppliers s ON s.id = p.supplier_id
`;

function sendError(res, status, message, data) {
  const response = {
    success: false,
    message,
  };

  if (data !== undefined) response.data = data;

  return res.status(status).json(response);
}

function parsePositiveInt(value) {
  if (!/^\d+$/.test(String(value))) {
    return null;
  }

  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function optionalTrimmedString(value, field, maxLength) {
  if (value === undefined || value === null) {
    return { value: null };
  }

  if (typeof value !== 'string') {
    return { error: `${field} debe ser texto` };
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return { value: null };
  }

  if (trimmed.length > maxLength) {
    return { error: `${field} no puede superar ${maxLength} caracteres` };
  }

  return { value: trimmed };
}

function requiredTrimmedString(value, field, maxLength) {
  if (typeof value !== 'string') {
    return { error: `${field} es obligatorio` };
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return { error: `${field} no puede estar vacío` };
  }

  if (trimmed.length > maxLength) {
    return { error: `${field} no puede superar ${maxLength} caracteres` };
  }

  return { value: trimmed };
}

function parseQuantity(value, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      return { error: 'La cantidad es obligatoria' };
    }

    return { omitted: true };
  }

  if (typeof value !== 'number' && typeof value !== 'string') {
    return { error: 'La cantidad debe ser un número' };
  }

  const quantity = Number(value);

  if (!Number.isFinite(quantity)) {
    return { error: 'La cantidad debe ser un número válido' };
  }

  if (quantity < 0) {
    return { error: 'La cantidad no puede ser negativa' };
  }

  if (quantity > 9999999999.99) {
    return { error: 'La cantidad supera el máximo permitido' };
  }

  return { value: quantity };
}

function parseSupplierIdInput(value) {
  if (value === undefined || value === null || value === '') {
    return { value: null };
  }

  const id = parsePositiveInt(value);

  if (!id) {
    return { error: 'El ID del proveedor no es válido' };
  }

  return { value: id };
}

function duplicateMessage(error) {
  const sqlMessage = error.sqlMessage || '';

  if (sqlMessage.includes('unique_barcode')) {
    return 'Ya existe un producto con ese código de barras';
  }

  if (sqlMessage.includes('unique_supplier_ref')) {
    return 'Ya existe un producto con esa referencia de proveedor';
  }

  return 'Ya existe un producto con esos datos';
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

async function supplierExists(supplierId) {
  const [rows] = await pool.query('SELECT id FROM suppliers WHERE id = ?', [supplierId]);
  return rows.length > 0;
}

async function getProductByIdRow(id) {
  const [rows] = await pool.query(`${PRODUCT_SELECT} WHERE p.id = ?`, [id]);
  return rows[0] || null;
}

async function getProductBySupplierRef(supplierRef, excludedId = null) {
  if (!supplierRef) return null;

  const params = [supplierRef];
  let filter = 'TRIM(p.supplier_ref) = ?';

  if (excludedId) {
    filter += ' AND p.id <> ?';
    params.push(excludedId);
  }

  const [rows] = await pool.query(
    `${PRODUCT_SELECT} WHERE ${filter} LIMIT 1`,
    params
  );
  return rows[0] || null;
}

async function productMovementCount(productId) {
  const [[{ total }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM inventory_movements WHERE product_id = ?',
    [productId]
  );
  return Number(total);
}

function validateProductPayload(body, { isUpdate = false } = {}) {
  const barcode = requiredTrimmedString(body?.barcode, 'El código de barras', 50);
  if (barcode.error) return barcode;

  const name = requiredTrimmedString(body?.name, 'El nombre', 150);
  if (name.error) return name;

  const supplier_ref = optionalTrimmedString(body?.supplier_ref, 'La referencia proveedor', 100);
  if (supplier_ref.error) return supplier_ref;

  const description = optionalTrimmedString(body?.description, 'La descripción', 65535);
  if (description.error) return description;

  const location = optionalTrimmedString(body?.location, 'La ubicación', 150);
  if (location.error) return location;

  const image = optionalTrimmedString(body?.image, 'La imagen', 255);
  if (image.error) return image;

  const supplierId = parseSupplierIdInput(body?.supplier_id);
  if (supplierId.error) return supplierId;

  const quantity = parseQuantity(body?.quantity, { required: isUpdate && body?.quantity !== undefined });
  if (quantity.error) return quantity;

  return {
    value: {
      barcode: barcode.value,
      name: name.value,
      supplier_ref: supplier_ref.value,
      description: description.value,
      location: location.value,
      image: image.value,
      supplier_id: supplierId.value,
      quantity,
    },
  };
}

async function listProducts(req, res) {
  const { q, supplier_id: supplierIdQuery } = req.query;
  const filters = ['p.active = 1'];
  const params = [];

  if (supplierIdQuery !== undefined && supplierIdQuery !== '') {
    const supplierId = parsePositiveInt(supplierIdQuery);

    if (!supplierId) {
      return sendError(res, 400, 'El ID del proveedor no es válido');
    }

    filters.push('p.supplier_id = ?');
    params.push(supplierId);
  }

  if (q !== undefined && String(q).trim() !== '') {
    const term = `%${escapeLike(String(q).trim())}%`;
    filters.push(
      '(p.name LIKE ? ESCAPE \'\\\\\' OR p.barcode LIKE ? ESCAPE \'\\\\\' OR p.supplier_ref LIKE ? ESCAPE \'\\\\\')'
    );
    params.push(term, term, term);
  }

  try {
    const [rows] = await pool.query(
      `${PRODUCT_SELECT} WHERE ${filters.join(' AND ')} ORDER BY p.name ASC`,
      params
    );

    return res.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al listar los productos');
  }
}

async function getProductById(req, res) {
  const id = parsePositiveInt(req.params.id);

  if (!id) {
    return sendError(res, 400, 'El ID del producto no es válido');
  }

  try {
    const product = await getProductByIdRow(id);

    if (!product) {
      return sendError(res, 404, 'Producto no encontrado');
    }

    return res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al consultar el producto');
  }
}

async function createProduct(req, res) {
  const validated = validateProductPayload(req.body);

  if (validated.error) {
    return sendError(res, 400, validated.error);
  }

  const payload = validated.value;
  const quantity = payload.quantity.omitted ? 0 : payload.quantity.value;

  try {
    if (payload.supplier_id && !(await supplierExists(payload.supplier_id))) {
      return sendError(res, 400, 'El proveedor indicado no existe');
    }

    const productWithSameReference = await getProductBySupplierRef(payload.supplier_ref);
    if (productWithSameReference) {
      return sendError(
        res,
        409,
        `La referencia de proveedor "${payload.supplier_ref}" ya pertenece a "${productWithSameReference.name}"`,
        productWithSameReference
      );
    }

    const [result] = await pool.query(
      `INSERT INTO products
        (barcode, supplier_ref, name, description, supplier_id, quantity, location, image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.barcode,
        payload.supplier_ref,
        payload.name,
        payload.description,
        payload.supplier_id,
        quantity,
        payload.location,
        payload.image,
      ]
    );

    const product = await getProductByIdRow(result.insertId);

    return res.status(201).json({
      success: true,
      message: 'Producto registrado correctamente',
      data: product,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      if (payload.supplier_ref) {
        const productWithSameReference = await getProductBySupplierRef(payload.supplier_ref);
        if (productWithSameReference) {
          return sendError(
            res,
            409,
            `La referencia de proveedor "${payload.supplier_ref}" ya pertenece a "${productWithSameReference.name}"`,
            productWithSameReference
          );
        }
      }
      return sendError(res, 409, duplicateMessage(error));
    }

    console.error(error.message);
    return sendError(res, 500, 'Error al registrar el producto');
  }
}

async function updateProduct(req, res) {
  const id = parsePositiveInt(req.params.id);

  if (!id) {
    return sendError(res, 400, 'El ID del producto no es válido');
  }

  const validated = validateProductPayload(req.body, { isUpdate: true });

  if (validated.error) {
    return sendError(res, 400, validated.error);
  }

  const payload = validated.value;

  try {
    const current = await getProductByIdRow(id);

    if (!current) {
      return sendError(res, 404, 'Producto no encontrado');
    }

    if (payload.supplier_id && !(await supplierExists(payload.supplier_id))) {
      return sendError(res, 400, 'El proveedor indicado no existe');
    }

    const productWithSameReference = await getProductBySupplierRef(payload.supplier_ref, id);
    if (productWithSameReference) {
      return sendError(
        res,
        409,
        `La referencia de proveedor "${payload.supplier_ref}" ya pertenece a "${productWithSameReference.name}"`,
        productWithSameReference
      );
    }

    let quantity = Number(current.quantity);

    if (!payload.quantity.omitted) {
      const movementCount = await productMovementCount(id);
      const nextQuantity  = payload.quantity.value;

      if (movementCount > 1 && Number(nextQuantity) !== Number(current.quantity)) {
        return sendError(
          res,
          409,
          'No se puede modificar la existencia porque el producto ya tiene movimientos. Registra una entrada, salida o ajuste.'
        );
      }

      quantity = nextQuantity;
    }

    await pool.query(
      `UPDATE products
       SET barcode = ?, supplier_ref = ?, name = ?, description = ?, supplier_id = ?,
           quantity = ?, location = ?, image = ?
       WHERE id = ?`,
      [
        payload.barcode,
        payload.supplier_ref,
        payload.name,
        payload.description,
        payload.supplier_id,
        quantity,
        payload.location,
        payload.image,
        id,
      ]
    );

    const product = await getProductByIdRow(id);

    return res.json({
      success: true,
      message: 'Producto actualizado correctamente',
      data: product,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      if (payload.supplier_ref) {
        const productWithSameReference = await getProductBySupplierRef(payload.supplier_ref, id);
        if (productWithSameReference) {
          return sendError(
            res,
            409,
            `La referencia de proveedor "${payload.supplier_ref}" ya pertenece a "${productWithSameReference.name}"`,
            productWithSameReference
          );
        }
      }
      return sendError(res, 409, duplicateMessage(error));
    }

    console.error(error.message);
    return sendError(res, 500, 'Error al actualizar el producto');
  }
}

async function deleteProduct(req, res) {
  const id = parsePositiveInt(req.params.id);

  if (!id) {
    return sendError(res, 400, 'El ID del producto no es válido');
  }

  try {
    const product = await getProductByIdRow(id);

    if (!product) {
      return sendError(res, 404, 'Producto no encontrado');
    }

    if (Number(product.active) === 0) {
      return sendError(res, 409, 'El producto ya está desactivado');
    }

    await pool.query('UPDATE products SET active = 0 WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: 'Producto desactivado correctamente',
    });
  } catch (error) {
    console.error(error.message);
    return sendError(res, 500, 'Error al desactivar el producto');
  }
}

module.exports = {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
