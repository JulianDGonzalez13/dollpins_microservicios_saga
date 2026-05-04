-- ============================================
-- DB INVENTARIO - Dollpins
-- ============================================

CREATE TABLE IF NOT EXISTS productos (
    id          SERIAL PRIMARY KEY,
    nombre      VARCHAR(150) NOT NULL,
    descripcion TEXT,
    precio      NUMERIC(10, 2) NOT NULL,
    stock       INTEGER NOT NULL DEFAULT 0,
    punto_venta VARCHAR(100) NOT NULL DEFAULT 'tienda-principal',
    creado_en   TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reservas (
    id           SERIAL PRIMARY KEY,
    saga_id      VARCHAR(100) NOT NULL,
    producto_id  INTEGER NOT NULL REFERENCES productos(id),
    cantidad     INTEGER NOT NULL,
    estado       VARCHAR(20) NOT NULL DEFAULT 'RESERVADO',
    -- RESERVADO | CONFIRMADO | LIBERADO
    creado_en    TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reservas_saga ON reservas(saga_id);

INSERT INTO productos (nombre, descripcion, precio, stock, punto_venta) VALUES
  ('Pin Mariposa Dorada',    'Pin metálico esmaltado con diseño de mariposa dorada', 12500, 50, 'tienda-principal'),
  ('Pin Corazón Vintage',    'Pin retro en forma de corazón color burdeos',          9800,  30, 'tienda-principal'),
  ('Pin Estrella Plateada',  'Pin estrella de 5 puntas con acabado plateado mate',   11000, 25, 'punto-comision-1'),
  ('Pin Flor Esmaltada',     'Pin flor de loto con esmalte de colores',             14000, 15, 'evento-feria-2024'),
  ('Pin Gato Pixel',         'Pin gato en estilo pixel art, edición limitada',      18000,  8, 'canal-digital');
