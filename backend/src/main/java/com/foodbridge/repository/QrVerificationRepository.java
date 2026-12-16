package com.foodbridge.repository;

import com.foodbridge.entity.QrVerification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface QrVerificationRepository extends JpaRepository<QrVerification, Long> {

    Optional<QrVerification> findByToken(String token);

    List<QrVerification> findByDonationIdOrderByCreatedAtDesc(Long donationId);

    List<QrVerification> findByAllocationIdOrderByCreatedAtDesc(Long allocationId);

    List<QrVerification> findByFoodRequestIdOrderByCreatedAtDesc(Long requestId);

    List<QrVerification> findByDonation_Donor_IdOrderByCreatedAtDesc(Long donorId);

    List<QrVerification> findAllByOrderByCreatedAtDesc();

    List<QrVerification> findByStatusAndExpiresAtBefore(String status, LocalDateTime time);
}
