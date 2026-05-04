package com.dollpins.inventario.repository;

import com.dollpins.inventario.model.Reserva;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;
import java.util.List;

@Repository
public interface ReservaRepository extends JpaRepository<Reserva, Long> {
    Optional<Reserva> findBySagaIdAndEstado(String sagaId, String estado);
    List<Reserva> findBySagaId(String sagaId);
    boolean existsBySagaId(String sagaId);
}
