-- ============================================
-- DB ORDENES - Dollpins
-- ============================================

CREATE TABLE IF NOT EXISTS ordenes (
    id            SERIAL PRIMARY KEY,
    saga_id       VARCHAR(100) NOT NULL UNIQUE,
    cliente_nombre VARCHAR(150) NOT NULL,
    cliente_email  VARCHAR(150) NOT NULL,
    producto_id   INTEGER NOT NULL,
    cantidad      INTEGER NOT NULL,
    total         NUMERIC(10, 2) NOT NULL,
    estado        VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    -- PENDIENTE | CONFIRMADA | CANCELADA
    canal_venta   VARCHAR(100) NOT NULL DEFAULT 'web',
    creado_en     TIMESTAMP DEFAULT NOW(),
    actualizado_en TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ordenes_saga    ON ordenes(saga_id);
CREATE INDEX IF NOT EXISTS idx_ordenes_cliente ON ordenes(cliente_email);
CREATE INDEX IF NOT EXISTS idx_ordenes_estado  ON ordenes(estado);
