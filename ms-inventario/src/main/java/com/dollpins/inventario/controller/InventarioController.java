package com.dollpins.inventario.controller;

import com.dollpins.inventario.dto.InventarioDto;
import com.dollpins.inventario.service.InventarioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/inventario")
@RequiredArgsConstructor
public class InventarioController {

    private final InventarioService service;

    // Health check
    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of(
                "servicio", "ms-inventario",
                "estado", "UP",
                "tecnologia", "Spring Boot 3"
        ));
    }

    // Listar productos disponibles
    @GetMapping("/productos")
    public ResponseEntity<List<InventarioDto.ProductoResponse>> listarProductos() {
        return ResponseEntity.ok(service.listarProductos());
    }

    // SAGA - Paso 1: Reservar stock
    @PostMapping("/reservar")
    public ResponseEntity<?> reservarStock(@Valid @RequestBody InventarioDto.ReservaRequest req) {
        try {
            InventarioDto.ReservaResponse resp = service.reservarStock(req);
            return ResponseEntity.ok(resp);
        } catch (IllegalArgumentException e) {
            log.error("[SAGA {}] Error al reservar: {}", req.getSagaId(), e.getMessage());
            return ResponseEntity.badRequest().body(Map.of(
                    "error", e.getMessage(),
                    "sagaId", req.getSagaId()
            ));
        } catch (IllegalStateException e) {
            log.error("[SAGA {}] Stock insuficiente: {}", req.getSagaId(), e.getMessage());
            return ResponseEntity.status(409).body(Map.of(
                    "error", e.getMessage(),
                    "sagaId", req.getSagaId()
            ));
        }
    }

    // SAGA - Compensación: Liberar stock
    @PostMapping("/liberar")
    public ResponseEntity<?> liberarStock(@Valid @RequestBody InventarioDto.LiberarRequest req) {
        try {
            InventarioDto.ReservaResponse resp = service.liberarStock(req);
            return ResponseEntity.ok(resp);
        } catch (IllegalStateException e) {
            log.error("[SAGA {}] Error al liberar: {}", req.getSagaId(), e.getMessage());
            return ResponseEntity.status(404).body(Map.of(
                    "error", e.getMessage(),
                    "sagaId", req.getSagaId()
            ));
        }
    }
}
