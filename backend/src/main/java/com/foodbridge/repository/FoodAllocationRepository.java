package com.foodbridge.repository;

import com.foodbridge.entity.FoodAllocation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FoodAllocationRepository extends JpaRepository<FoodAllocation, Long> {

    List<FoodAllocation> findByNgoIdOrderByAllocatedAtDesc(Long ngoId);

    List<FoodAllocation> findByReceiverIdOrderByAllocatedAtDesc(Long receiverId);

    List<FoodAllocation> findByDonationIdOrderByAllocatedAtDesc(Long donationId);

    List<FoodAllocation> findByDonation_Donor_IdOrderByAllocatedAtDesc(Long donorId);

    List<FoodAllocation> findAllByOrderByAllocatedAtDesc();
}
