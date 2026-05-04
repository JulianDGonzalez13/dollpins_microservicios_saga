-- ============================================
-- DB NOTIFICACIONES - Dollpins
-- ============================================

CREATE TABLE IF NOT EXISTS notificaciones (
    id           SERIAL PRIMARY KEY,
    saga_id      VARCHAR(100) NOT NULL,
    tipo         VARCHAR(30)  NOT NULL,
    -- COMPRA_EXITOSA | COMPRA_FALLIDA | COMPENSACION
    destinatario VARCHAR(150) NOT NULL,
    mensaje      TEXT         NOT NULL,
    estado       VARCHAR(20)  NOT NULL DEFAULT 'ENVIADA',
    creado_en    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saga_log (
    id          SERIAL PRIMARY KEY,
    saga_id     VARCHAR(100) NOT NULL,
    paso        VARCHAR(50)  NOT NULL,
    accion      VARCHAR(20)  NOT NULL,
    -- EJECUTAR | COMPENSAR
    resultado   VARCHAR(20)  NOT NULL,
    -- OK | ERROR
    detalle     TEXT,
    creado_en   TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_saga ON notificaciones(saga_id);
CREATE INDEX IF NOT EXISTS idx_saga_log   ON saga_log(saga_id);
