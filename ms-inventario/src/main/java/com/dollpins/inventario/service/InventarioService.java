package com.dollpins.inventario.service;

import com.dollpins.inventario.dto.InventarioDto;
import com.dollpins.inventario.model.Producto;
import com.dollpins.inventario.model.Reserva;
import com.dollpins.inventario.repository.ProductoRepository;
import com.dollpins.inventario.repository.ReservaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class InventarioService {

    private final ProductoRepository productoRepo;
    private final ReservaRepository reservaRepo;

    // Paso 1 de la Saga: Reservar stock
    @Transactional
    public InventarioDto.ReservaResponse reservarStock(InventarioDto.ReservaRequest req) {
        log.info("[SAGA {}] Iniciando reserva de {} unidades del producto {}",
                req.getSagaId(), req.getCantidad(), req.getProductoId());

        if (reservaRepo.existsBySagaId(req.getSagaId())) {
            log.warn("[SAGA {}] Reserva ya existente", req.getSagaId());
            Reserva existente = reservaRepo
                    .findBySagaIdAndEstado(req.getSagaId(), "RESERVADO")
                    .orElseThrow(() -> new IllegalStateException("Reserva en estado inválido para saga " + req.getSagaId()));
            return buildResponse(existente, "Reserva ya existente");
        }

        Producto producto = productoRepo.findById(req.getProductoId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Producto no encontrado: " + req.getProductoId()));

        if (producto.getStock() < req.getCantidad()) {
            throw new IllegalStateException(
                    String.format("Stock insuficiente. Disponible: %d, Solicitado: %d",
                            producto.getStock(), req.getCantidad()));
        }

        producto.setStock(producto.getStock() - req.getCantidad());
        productoRepo.save(producto);

        Reserva reserva = new Reserva();
        reserva.setSagaId(req.getSagaId());
        reserva.setProducto(producto);
        reserva.setCantidad(req.getCantidad());
        reserva.setEstado("RESERVADO");
        reservaRepo.save(reserva);

        log.info("[SAGA {}] Stock reservado exitosamente. Stock restante: {}",
                req.getSagaId(), producto.getStock());

        return buildResponse(reserva, "Stock reservado correctamente");
    }

    // Compensación: Liberar stock (rollback)
    @Transactional
    public InventarioDto.ReservaResponse liberarStock(InventarioDto.LiberarRequest req) {
        log.warn("[SAGA {}] Iniciando compensación: liberar stock. Motivo: {}",
                req.getSagaId(), req.getMotivo());

        Reserva reserva = reservaRepo
                .findBySagaIdAndEstado(req.getSagaId(), "RESERVADO")
                .orElseThrow(() -> new IllegalStateException(
                        "No se encontró reserva activa para saga: " + req.getSagaId()));

        Producto producto = reserva.getProducto();
        producto.setStock(producto.getStock() + reserva.getCantidad());
        productoRepo.save(producto);

        reserva.setEstado("LIBERADO");
        reservaRepo.save(reserva);

        log.info("[SAGA {}] Compensación aplicada. Stock restaurado: {}",
                req.getSagaId(), producto.getStock());

        return buildResponse(reserva, "Stock liberado (compensación aplicada)");
    }

    // Listar Productos
    public List<InventarioDto.ProductoResponse> listarProductos() {
        return productoRepo.findAll().stream().map(p -> {
            InventarioDto.ProductoResponse dto = new InventarioDto.ProductoResponse();
            dto.setId(p.getId());
            dto.setNombre(p.getNombre());
            dto.setDescripcion(p.getDescripcion());
            dto.setPrecio(p.getPrecio());
            dto.setStock(p.getStock());
            dto.setPuntoVenta(p.getPuntoVenta());
            return dto;
        }).collect(Collectors.toList());
    }

    // Helper
    private InventarioDto.ReservaResponse buildResponse(Reserva r, String mensaje) {
        InventarioDto.ReservaResponse resp = new InventarioDto.ReservaResponse();
        resp.setSagaId(r.getSagaId());
        resp.setReservaId(r.getId());
        resp.setProductoId(r.getProducto().getId());
        resp.setNombreProducto(r.getProducto().getNombre());
        resp.setCantidadReservada(r.getCantidad());
        resp.setStockRestante(r.getProducto().getStock());
        resp.setEstado(r.getEstado());
        resp.setMensaje(mensaje);
        return resp;
    }
}
