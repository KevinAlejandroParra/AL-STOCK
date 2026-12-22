# AL-STOCK

Aplicación local de inventario y logística para administrar productos, existencias, proveedores y movimientos de despacho hacia las sedes de los parques Game Box.

El proyecto está dividido en dos servicios:

- **Frontend:** Next.js 16, React 19 y TypeScript.
- **Backend:** API REST con Node.js, Express 5 y MySQL.

## Funcionalidades

- Registro y administración de productos.
- Control de existencias por entradas, salidas y ajustes.
- Histórico de movimientos con responsable y ubicación.
- Administración de proveedores y usuarios responsables.
- Consulta y filtrado de inventario.
- Desactivación de productos sin perder su historial.
- Exportación profesional a Excel con hojas de inventario, movimientos y proveedores.
- Lectura local de códigos mediante OCR con Tesseract.js.
- Estadísticas generales y movimientos recientes.

## Stack tecnológico

| Capa | Tecnologías |
| --- | --- |
| Aplicación web | Next.js 16, React 19, TypeScript |
| Interfaz y utilidades | Tailwind CSS, ExcelJS, FileSaver, Tesseract.js |
| API | Node.js, Express 5 |
| Base de datos | MySQL 8 |
| Proceso en producción | PM2 |

## Requisitos

- Node.js 20.9 o superior.
- npm.
- MySQL 8 o compatible.
- Navegador moderno con acceso a la cámara si se utiliza el reconocimiento OCR.

## Configuración

### 1. Clonar el repositorio

```bash
git clone https://github.com/KevinAlejandroParra/AL-STOCK.git
cd AL-STOCK
```

### 2. Crear la base de datos

Importa el archivo [`alstockbd.sql`](./alstockbd.sql) con MySQL Workbench, HeidiSQL, phpMyAdmin o la CLI:

```bash
mysql -u root -p < alstockbd.sql
```

El script crea la base de datos `alstock` y las tablas necesarias:

- `products`
- `suppliers`
- `inventory_movements`
- `locations`
- `responsible_users`

Si la base de datos ya existe y aún no tiene el índice único de referencias de proveedor, ejecuta primero el procedimiento de revisión incluido en [`backend/sql/20261008_unique_supplier_reference.sql`](./backend/sql/20261008_unique_supplier_reference.sql).

### 3. Configurar el backend

La API utiliza variables de entorno en `backend/.env`:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=alstock_user
DB_PASSWORD=CAMBIA_ESTA_CONTRASENA
DB_NAME=alstock
```

Crea un usuario de MySQL con acceso a la base de datos o usa las credenciales locales que correspondan. No subas contraseñas reales al repositorio.

Instala las dependencias e inicia la API:

```bash
cd backend
npm install
npm run dev
```

La API quedará disponible en `http://localhost:5000`. Comprueba su estado con:

```text
GET http://localhost:5000/api/health
```

### 4. Configurar el frontend

Desde otra terminal:

```bash
cd frontend
npm install
```

Crea `frontend/.env.local` con la URL pública del backend:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
INTERNAL_API_URL=http://127.0.0.1:5000/api
```

Inicia el entorno de desarrollo:

```bash
npm run dev
```

Abre `http://localhost:3000`.

> Cuando se ejecuta Next.js en otra máquina o desde la red local, reemplaza `localhost` por la dirección IP del equipo que sirve la API y ajusta `allowedDevOrigins` si es necesario.

## Ejecución en producción

Construye el frontend y inicia ambos servicios:

```bash
cd frontend
npm run build
npm start

cd ../backend
npm start
```

El repositorio también incluye archivos de configuración de PM2:

- `backend/ecosystem.config.js`
- `frontend/ecosystem.config.js`

Antes de usarlos, reemplaza las rutas absolutas de ejemplo por la ubicación real del proyecto y ejecuta:

```bash
cd backend
pm2 start ecosystem.config.js

cd ../frontend
pm2 start ecosystem.config.js
```

## API principal

| Recurso | Métodos disponibles |
| --- | --- |
| `/api/products` | Listar, consultar, crear, actualizar y desactivar productos |
| `/api/movements` | Consultar y registrar entradas, salidas y ajustes |
| `/api/suppliers` | Administrar proveedores |
| `/api/locations` | Consultar y crear ubicaciones |
| `/api/responsible-users` | Consultar y crear responsables |
| `/api/stats` | Obtener indicadores y movimientos recientes |
| `/api/export` | Obtener los datos para generar el archivo Excel |
| `/api/health` | Verificar la API y la conexión con MySQL |

Las respuestas utilizan JSON y siguen una estructura basada en `success`, `message` y `data`.

## Reglas de inventario

- Una salida no puede superar la existencia actual.
- Los ajustes representan la existencia absoluta final del producto.
- Los movimientos se registran dentro de una transacción de MySQL.
- Los productos desactivados no permiten nuevos movimientos.
- Una vez que un producto tiene movimientos, su existencia no se modifica directamente desde su edición.
- Los códigos de barras y las referencias de proveedor deben ser únicos.
- Los productos se desactivan mediante una eliminación lógica.

## Exportación a Excel

La exportación genera un libro con tres hojas:

1. Inventario completo.
2. Histórico de movimientos.
3. Catálogo de proveedores.

Cada hoja incluye estilos, filtros, formato de fechas y ajustes de columnas.

## Estado actual

El repositorio contiene la API, el esquema de base de datos y las utilidades compartidas del frontend. La interfaz Next.js puede reconstruirse en `frontend/app` utilizando los hooks y el cliente HTTP disponibles en `frontend/lib`.
