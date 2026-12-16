package com.foodbridge.service;

import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.FoodRequest;
import com.foodbridge.entity.QrVerification;
import com.foodbridge.entity.User;
import com.foodbridge.repository.FoodDonationRepository;
import com.foodbridge.repository.FoodRequestRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class FoodRequestService {

    private final FoodRequestRepository foodRequestRepository;
    private final FoodDonationRepository foodDonationRepository;
    private final NotificationService notificationService;

    @Autowired(required = false)
    private QrVerificationService qrVerificationService;

    public FoodRequestService(
            FoodRequestRepository foodRequestRepository,
            FoodDonationRepository foodDonationRepository,
            NotificationService notificationService) {

        this.foodRequestRepository = foodRequestRepository;
        this.foodDonationRepository = foodDonationRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public FoodRequest createRequest(
            Long donationId,
            Double requestedQuantity,
            String message,
            User receiver) {

        if (receiver == null) {
            throw new RuntimeException("Receiver not found");
        }

        if (requestedQuantity == null || requestedQuantity <= 0) {
            throw new IllegalArgumentException("Requested quantity must be greater than zero");
        }

        FoodDonation donation = foodDonationRepository.findById(donationId)
                .orElseThrow(() -> new RuntimeException("Food donation not found"));

        if (!"AVAILABLE".equalsIgnoreCase(donation.getStatus())) {
            throw new IllegalArgumentException("This food donation is not available");
        }

        if (donation.getExpiryAt() != null && !donation.getExpiryAt().isAfter(LocalDateTime.now())) {
            throw new IllegalArgumentException("This food donation has already expired");
        }

        if (donation.getDonor() != null && donation.getDonor().getId().equals(receiver.getId())) {
            throw new IllegalArgumentException("You cannot request your own donation");
        }

        if (requestedQuantity > donation.getQuantity()) {
            throw new IllegalArgumentException("Requested quantity exceeds available quantity");
        }

        FoodRequest request = new FoodRequest();
        request.setDonation(donation);
        request.setReceiver(receiver);
        request.setRequestedQuantity(requestedQuantity);
        request.setMessage(message);
        request.setStatus("PENDING");

        FoodRequest saved = foodRequestRepository.save(request);

        notificationService.createNotification(
                donation.getDonor(),
                "New Request for " + donation.getFoodName(),
                String.format(
                        "%s requested %s %s of %s.",
                        receiver.getFullName(),
                        requestedQuantity,
                        donation.getUnit(),
                        donation.getFoodName()),
                "REQUEST_RECEIVED",
                donation.getId(),
                saved.getId());

        return saved;
    }

    @Transactional(readOnly = true)
    public List<FoodRequest> getReceiverRequests(Long receiverId) {
        return foodRequestRepository.findByReceiverIdOrderByRequestedAtDesc(receiverId);
    }

    @Transactional(readOnly = true)
    public List<FoodRequest> getDonorRequests(Long donorId) {
        return foodRequestRepository.findByDonation_Donor_IdOrderByRequestedAtDesc(donorId);
    }

    @Transactional(readOnly = true)
    public List<FoodRequest> getApprovedPickupTasks() {
        return foodRequestRepository.findByStatusInOrderByRequestedAtDesc(
                List.of("APPROVED", "COLLECTED"));
    }

    @Transactional
    public FoodRequest approveRequest(Long requestId, Long donorId) {
        FoodRequest request = getRequestAndVerifyDonor(requestId, donorId);

        if (!"PENDING".equalsIgnoreCase(request.getStatus())) {
            throw new IllegalArgumentException("Only pending requests can be approved");
        }

        FoodDonation donation = foodDonationRepository
                .findByIdForUpdate(request.getDonation().getId())
                .orElse(request.getDonation());

        if (!"AVAILABLE".equalsIgnoreCase(donation.getStatus())) {
            throw new IllegalArgumentException("This food donation is no longer available");
        }

        double availableQuantity = donation.getQuantity();
        double requestedQuantity = request.getRequestedQuantity();

        if (requestedQuantity > availableQuantity) {
            throw new IllegalArgumentException("Insufficient food quantity available");
        }

        double remainingQuantity = Math.round((availableQuantity - requestedQuantity) * 100.0) / 100.0;
        donation.setQuantity(remainingQuantity);

        if (remainingQuantity <= 0) {
            donation.setQuantity(0.0);
            donation.setStatus("UNAVAILABLE");
        }

        request.setStatus("APPROVED");

        foodDonationRepository.save(donation);
        FoodRequest saved = foodRequestRepository.save(request);

        String qrInfo = "";
        if (qrVerificationService != null && donation.getDonor() != null) {
            QrVerification pickupQr = qrVerificationService.generateQr(
                    donation.getId(), saved.getId(), null, "PICKUP", donation.getDonor());
            qrInfo = " Pickup QR token: " + pickupQr.getToken() + ".";
        }

        notificationService.broadcastAvailabilityChange("DONATION_UPDATED", donation);

        String approvalMessage = String.format(
                "Your request for %s %s was approved! Pickup at: %s.%s",
                requestedQuantity,
                donation.getUnit(),
                donation.getPickupAddress(),
                qrInfo);

        notificationService.createNotification(
                request.getReceiver(),
                "Request Approved: " + donation.getFoodName(),
                approvalMessage,
                "REQUEST_APPROVED",
                donation.getId(),
                saved.getId());

        notificationService.sendPhoneAlert(
                request.getReceiver(),
                "REQUEST_ACCEPTED",
                "FoodBridge: Your request for " + donation.getFoodName() + " ("
                        + requestedQuantity + " " + donation.getUnit()
                        + ") was ACCEPTED. Pickup: " + donation.getPickupAddress() + "." + qrInfo,
                donation.getId(),
                saved.getId());

        return saved;
    }

    @Transactional
    public FoodRequest rejectRequest(Long requestId, Long donorId) {
        FoodRequest request = getRequestAndVerifyDonor(requestId, donorId);

        if (!"PENDING".equalsIgnoreCase(request.getStatus())) {
            throw new IllegalArgumentException("Only pending requests can be rejected");
        }

        request.setStatus("REJECTED");
        FoodRequest saved = foodRequestRepository.save(request);

        notificationService.createNotification(
                request.getReceiver(),
                "Request Declined: " + request.getDonation().getFoodName(),
                "The donor could not fulfill this request. Explore other nearby surplus food.",
                "REQUEST_REJECTED",
                request.getDonation().getId(),
                saved.getId());

        notificationService.sendPhoneAlert(
                request.getReceiver(),
                "REQUEST_REJECTED",
                "FoodBridge: Your request for " + request.getDonation().getFoodName()
                        + " was declined. Check FoodBridge for other nearby surplus food.",
                request.getDonation().getId(),
                saved.getId());

        return saved;
    }

    @Transactional
    public FoodRequest completeRequest(Long requestId, User actor) {
        FoodRequest request = foodRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Food request not found"));

        if (!"APPROVED".equalsIgnoreCase(request.getStatus())
                && !"COLLECTED".equalsIgnoreCase(request.getStatus())) {
            throw new IllegalArgumentException("Only approved or collected requests can be marked completed");
        }

        boolean isDonor = request.getDonation().getDonor().getId().equals(actor.getId());
        boolean isReceiver = request.getReceiver().getId().equals(actor.getId());
        boolean isVolunteerOrAdmin = actor.getRole() != null
                && ("VOLUNTEER".equalsIgnoreCase(actor.getRole().name())
                || "ADMIN".equalsIgnoreCase(actor.getRole().name()));

        if (!isDonor && !isReceiver && !isVolunteerOrAdmin) {
            throw new SecurityException("You are not authorized to complete this pickup");
        }

        request.setStatus("COMPLETED");
        FoodDonation donation = request.getDonation();
        if (donation.getQuantity() != null && donation.getQuantity() <= 0) {
            donation.setStatus("COMPLETED");
            foodDonationRepository.save(donation);
        }

        FoodRequest saved = foodRequestRepository.save(request);

        notificationService.createNotification(
                donation.getDonor(),
                "Pickup Completed: " + donation.getFoodName(),
                String.format(
                        "%s %s handed over to %s.",
                        request.getRequestedQuantity(),
                        donation.getUnit(),
                        request.getReceiver().getFullName()),
                "PICKUP_COMPLETED",
                donation.getId(),
                saved.getId());

        notificationService.createNotification(
                request.getReceiver(),
                "Handover Confirmed: " + donation.getFoodName(),
                "Thank you for rescuing surplus food with FoodBridge!",
                "PICKUP_COMPLETED",
                donation.getId(),
                saved.getId());

        return saved;
    }

    private FoodRequest getRequestAndVerifyDonor(Long requestId, Long donorId) {
        FoodRequest request = foodRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Food request not found"));

        Long requestDonorId = request.getDonation().getDonor().getId();
        if (!requestDonorId.equals(donorId)) {
            throw new SecurityException("You are not authorized to manage this request");
        }

        return request;
    }
}
