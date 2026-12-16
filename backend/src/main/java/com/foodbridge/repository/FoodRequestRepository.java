package com.foodbridge.repository;

import com.foodbridge.entity.FoodRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FoodRequestRepository
        extends JpaRepository<FoodRequest, Long> {

    List<FoodRequest> findByReceiverId(Long receiverId);

    List<FoodRequest> findByReceiverIdOrderByRequestedAtDesc(Long receiverId);

    List<FoodRequest> findByDonationId(Long donationId);

    List<FoodRequest> findByStatus(String status);

    List<FoodRequest> findByStatusOrderByRequestedAtDesc(String status);

    List<FoodRequest> findByStatusInOrderByRequestedAtDesc(List<String> statuses);

    List<FoodRequest> findByReceiverIdAndStatus(Long receiverId, String status);

    List<FoodRequest> findByDonation_Donor_Id(Long donorId);

    List<FoodRequest> findByDonation_Donor_IdOrderByRequestedAtDesc(Long donorId);
}
