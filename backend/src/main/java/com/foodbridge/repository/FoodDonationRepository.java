package com.foodbridge.repository;

import com.foodbridge.entity.FoodDonation;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface FoodDonationRepository
        extends JpaRepository<FoodDonation, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM FoodDonation d WHERE d.id = :id")
    Optional<FoodDonation> findByIdForUpdate(@Param("id") Long id);

    List<FoodDonation> findByDonorId(Long donorId);

    List<FoodDonation> findByDonorIdOrderByCreatedAtDesc(Long donorId);

    List<FoodDonation> findByStatus(String status);

    List<FoodDonation> findByStatusOrderByCreatedAtDesc(String status);

    List<FoodDonation> findByStatusAndExpiryAtBefore(String status, LocalDateTime time);
}
