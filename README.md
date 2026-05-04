# Dollpins — Transacciones Distribuidas con Patrón Saga
# Arquitectura
Cliente
   │
Orquestador Saga (Node.js 3000)
   ├── 1. Reservar stock  ->  MS Inventario  (Spring Boot 8081)  ->  PostgreSQL (5433)
   ├── 2. Crear orden     ->  MS Órdenes     (Node.js 8082)  ->  PostgreSQL (5434)
   └── 3. Notificar       ->  MS Notific.    (Node.js 8083)  ->  PostgreSQL (5435)

El orquestador coordina los pasos y ejecuta compensaciones si algo falla.

# Flujo orquestador saga
  1. Reservar stock       (ms-inventario)  -> si falla -> saga termina
  2. Crear orden          (ms-ordenes)     -> si falla -> compensar paso 1 (liberar stock y notificar fallo)
  3. Confirmar orden      (ms-ordenes)     -> si falla -> compensar paso 2 y 1 (cancelar orden, liberar stock y notificar fallo)
  4. Notificar éxito      (ms-notificaciones)

  Compensaciones (en orden inverso):
  Paso 3 falla -> cancelar orden, liberar stock, notificar fallo
  Paso 2 falla -> liberar stock, notificar fallo

# Flujo de compensación completo
Paso 1: Reservar stock     [ms-inventario]
   └── FALLA -> saga termina. Sin compensaciones

Paso 2: Crear orden        [ms-ordenes]
   └── FALLA -> Compensar:
       └── <- Liberar stock [ms-inventario]
       └── <- Notificar fallo al cliente [ms-notificaciones]

Paso 3: Confirmar orden    [ms-ordenes]
   └── FALLA -> Compensar:
       └── <- Cancelar orden [ms-ordenes]
       └── <- Liberar stock  [ms-inventario]
       └── <- Notificar fallo al cliente [ms-notificaciones]

Paso 4: Notificar éxito    [ms-notificaciones]
   └── <- FALLA -> Solo advertencia, es un añadido

# Para validar que todo este levantado
curl http://localhost:3000/health

# Ver productos disponibles
curl http://localhost:3000/api/productos

# Compra exitosa
curl -s -X POST http://localhost:3000/api/comprar \
  -H "Content-Type: application/json" \
  -d '{
    "productoId": 1,
    "cantidad": 5,
    "precioUnitario": 12500,
    "clienteNombre": "Julian",
    "clienteEmail": "juldgonzalezc@udistrital.edu.co",
    "canalVenta": "web"
  }'

# Compra fallida por stock insuficiente
curl -s -X POST http://localhost:3000/api/comprar \
  -H "Content-Type: application/json" \
  -d '{
    "productoId": 1,
    "cantidad": 999,
    "precioUnitario": 12500,
    "clienteNombre": "Julian",
    "clienteEmail": "juldgonzalezc@udistrital.edu.co",
    "canalVenta": "web"
  }'

# Compra fallida por datos mal ingresados
curl -s -X POST http://localhost:3000/api/comprar \
  -H "Content-Type: application/json" \
  -d '{
    "productoId": 1,
    "cantidad": -1,
    "precioUnitario": 12500,
    "clienteNombre": "Julian",
    "clienteEmail": "juldgonzalezc@udistrital.edu.co",
    "canalVenta": "web"
  }'

# Para ver logs de saga
curl http://localhost:3000/api/saga-log

# Para ver órdenes creadas
curl http://localhost:3000/api/ordenes

# Para ver notificaciones
curl http://localhost:3000/api/notificaciones

# Endpoints directos a cada microservicio
# MS Inventario (Springboot - puerto 8081)
GET  http://localhost:8081/api/inventario/health
GET  http://localhost:8081/api/inventario/productos
POST http://localhost:8081/api/inventario/reservar   -> saga
POST http://localhost:8081/api/inventario/liberar    -> compensación

### MS Órdenes (Node.js - puerto 8082)
GET  http://localhost:8082/api/ordenes/health
GET  http://localhost:8082/api/ordenes
POST http://localhost:8082/api/ordenes/crear         -> saga
POST http://localhost:8082/api/ordenes/confirmar     -> saga
POST http://localhost:8082/api/ordenes/cancelar      -> compensación

### MS Notificaciones (Node.js - puerto 8083)
GET  http://localhost:8083/api/notificaciones/health
GET  http://localhost:8083/api/notificaciones
GET  http://localhost:8083/api/notificaciones/saga-log
POST http://localhost:8083/api/notificaciones/compra-exitosa  -> saga
POST http://localhost:8083/api/notificaciones/compra-fallida  -> compensación

## Para ver logs en tiempo real
# Todos los servicios
docker compose logs -f

# orquestador
docker compose logs -f orchestrator

# inventario
docker compose logs -f ms-inventario

# ordenes
docker compose logs -f ms-ordenes

# notificaciones
docker compose logs -f ms-notificaciones

# Acceso a las bases de datos
# BD Inventario
docker exec -it dollpins-db-inventario psql -U dollpins -d db_inventario

# BD Órdenes
docker exec -it dollpins-db-ordenes psql -U dollpins -d db_ordenes

# BD Notificaciones
docker exec -it dollpins-db-notificaciones psql -U dollpins -d db_notificaciones