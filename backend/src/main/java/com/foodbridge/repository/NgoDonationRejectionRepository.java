package com.foodbridge.repository;

import com.foodbridge.entity.NgoDonationRejection;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NgoDonationRejectionRepository extends JpaRepository<NgoDonationRejection, Long> {

    boolean existsByNgoIdAndDonationId(Long ngoId, Long donationId);

    List<NgoDonationRejection> findByNgoIdOrderByRejectedAtDesc(Long ngoId);
}
