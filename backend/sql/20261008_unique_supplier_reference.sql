-- Ejecutar una sola vez en bases de datos ya existentes.
-- Antes de crear el índice, esta consulta debe devolver cero filas.
SELECT
  TRIM(supplier_ref) AS supplier_ref,
  COUNT(*) AS total
FROM products
WHERE supplier_ref IS NOT NULL
  AND TRIM(supplier_ref) <> ''
GROUP BY TRIM(supplier_ref)
HAVING COUNT(*) > 1;

-- Si la consulta anterior no devolvió filas, ejecutar esta sentencia.
ALTER TABLE products
  ADD UNIQUE INDEX unique_supplier_ref (supplier_ref);
