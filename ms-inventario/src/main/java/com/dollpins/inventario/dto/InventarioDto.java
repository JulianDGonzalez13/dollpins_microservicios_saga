package com.dollpins.inventario.dto;

import lombok.Data;
import jakarta.validation.constraints.*;

public class InventarioDto {

    @Data
    public static class ReservaRequest {
        @NotBlank(message = "sagaId es requerido")
        private String sagaId;

        @NotNull(message = "productoId es requerido")
        @Positive(message = "productoId debe ser positivo")
        private Long productoId;

        @NotNull(message = "cantidad es requerida")
        @Min(value = 1, message = "La cantidad mínima es 1")
        private Integer cantidad;
    }

    @Data
    public static class ReservaResponse {
        private String sagaId;
        private Long reservaId;
        private Long productoId;
        private String nombreProducto;
        private Integer cantidadReservada;
        private Integer stockRestante;
        private String estado;
        private String mensaje;
    }

    @Data
    public static class LiberarRequest {
        @NotBlank(message = "sagaId es requerido")
        private String sagaId;
        private String motivo;
    }

    @Data
    public static class ProductoResponse {
        private Long id;
        private String nombre;
        private String descripcion;
        private java.math.BigDecimal precio;
        private Integer stock;
        private String puntoVenta;
    }
}
