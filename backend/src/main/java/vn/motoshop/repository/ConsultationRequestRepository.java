package vn.motoshop.repository;

import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import vn.motoshop.entity.ConsultationRequest;

public interface ConsultationRequestRepository extends JpaRepository<ConsultationRequest, Long> {
  @Override
  @EntityGraph(attributePaths = {"product", "user"})
  Page<ConsultationRequest> findAll(Pageable pageable);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from ConsultationRequest c where c.id=:id")
  Optional<ConsultationRequest> lockById(@Param("id") Long id);
}
