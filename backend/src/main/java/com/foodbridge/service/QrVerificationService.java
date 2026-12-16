package com.foodbridge.service;

import com.foodbridge.entity.*;
import com.foodbridge.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class QrVerificationService {

    private final QrVerificationRepository qrRepository;
    private final FoodDonationRepository donationRepository;
    private final FoodRequestRepository requestRepository;
    private final FoodAllocationRepository allocationRepository;
    private final NotificationService notificationService;

    public QrVerificationService(
            QrVerificationRepository qrRepository,
            FoodDonationRepository donationRepository,
            FoodRequestRepository requestRepository,
            FoodAllocationRepository allocationRepository,
            NotificationService notificationService) {
        this.qrRepository = qrRepository;
        this.donationRepository = donationRepository;
        this.requestRepository = requestRepository;
        this.allocationRepository = allocationRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public QrVerification generateQr(
            Long donationId,
            Long requestId,
            Long allocationId,
            String stage,
            User actor) {

        String normalizedStage = (stage == null || stage.isBlank())
                ? "PICKUP"
                : stage.trim().toUpperCase();
        if (!"PICKUP".equals(normalizedStage) && !"DISTRIBUTION".equals(normalizedStage)) {
            throw new IllegalArgumentException("Stage must be PICKUP or DISTRIBUTION");
        }

        FoodDonation donation = donationRepository.findById(donationId)
                .orElseThrow(() -> new RuntimeException("Food donation not found"));

        FoodRequest foodRequest = requestId != null
                ? requestRepository.findById(requestId)
                        .orElseThrow(() -> new RuntimeException("Food request not found"))
                : null;

        FoodAllocation allocation = allocationId != null
                ? allocationRepository.findById(allocationId)
                        .orElseThrow(() -> new RuntimeException("Food allocation not found"))
                : null;

        // Authorization check: only donor, assigned NGO, receiver, or admin can generate QR
        boolean isDonor = donation.getDonor() != null && donation.getDonor().getId().equals(actor.getId());
        boolean isAdmin = actor.getRole() == UserRole.ADMIN;
        boolean isNgo = actor.getRole() == UserRole.NGO;
        boolean isRequestReceiver = foodRequest != null
                && foodRequest.getReceiver() != null
                && foodRequest.getReceiver().getId().equals(actor.getId());
        if (!isDonor && !isAdmin && !isNgo && !isRequestReceiver) {
            throw new SecurityException("Not authorized to generate QR code for this record");
        }

        // Reuse an existing ACTIVE token for the same target + stage if present
        List<QrVerification> existing = qrRepository.findByDonationIdOrderByCreatedAtDesc(donationId);
        for (QrVerification q : existing) {
            boolean sameStage = normalizedStage.equals(q.getStage());
            boolean sameReq = (requestId == null && q.getFoodRequest() == null)
                    || (requestId != null && q.getFoodRequest() != null && requestId.equals(q.getFoodRequest().getId()));
            boolean sameAlloc = (allocationId == null && q.getAllocation() == null)
                    || (allocationId != null && q.getAllocation() != null && allocationId.equals(q.getAllocation().getId()));
            if ("ACTIVE".equals(q.getStatus()) && sameStage && sameReq && sameAlloc
                    && q.getExpiresAt().isAfter(LocalDateTime.now())) {
                return q;
            }
        }

        LocalDateTime expiresAt = donation.getExpiryAt() != null
                && donation.getExpiryAt().isAfter(LocalDateTime.now())
                ? donation.getExpiryAt()
                : LocalDateTime.now().plusHours(12);

        QrVerification qr = new QrVerification();
        qr.setToken("FB-" + UUID.randomUUID().toString().replace("-", "").substring(0, 20).toUpperCase());
        qr.setDonation(donation);
        qr.setFoodRequest(foodRequest);
        qr.setAllocation(allocation);
        qr.setStage(normalizedStage);
        qr.setStatus("ACTIVE");
        qr.setExpiresAt(expiresAt);

        return qrRepository.save(qr);
    }

    @Transactional
    public QrVerification verifyToken(String rawToken, String notes, User actor) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalArgumentException("QR token is required");
        }

        QrVerification qr = qrRepository.findByToken(rawToken.trim())
                .orElseThrow(() -> new IllegalArgumentException("Invalid QR code: token not found"));

        if ("USED".equalsIgnoreCase(qr.getStatus())) {
            throw new IllegalArgumentException("This QR code has already been verified and cannot be reused");
        }
        if ("REVOKED".equalsIgnoreCase(qr.getStatus())) {
            throw new IllegalArgumentException("This QR code has been revoked");
        }
        if (qr.getExpiresAt() != null && qr.getExpiresAt().isBefore(LocalDateTime.now())) {
            qr.setStatus("EXPIRED");
            qrRepository.save(qr);
            throw new IllegalArgumentException("This QR code has expired");
        }

        String stage = qr.getStage();
        UserRole role = actor.getRole();
        FoodDonation donationRef = qr.getDonation();
        FoodAllocation allocationRef = qr.getAllocation();
        FoodRequest requestRef = qr.getFoodRequest();

        if ("PICKUP".equalsIgnoreCase(stage)) {
            if (role != UserRole.NGO && role != UserRole.VOLUNTEER && role != UserRole.ADMIN && role != UserRole.DONOR) {
                throw new SecurityException("Only authorized NGO, Volunteer, Donor, or Admin personnel can verify pickup");
            }
            if (role == UserRole.DONOR && donationRef.getDonor() != null
                    && !donationRef.getDonor().getId().equals(actor.getId())) {
                throw new SecurityException("Only the owning donor can verify this pickup QR");
            }
            if (role == UserRole.NGO && allocationRef != null && allocationRef.getNgo() != null
                    && !allocationRef.getNgo().getId().equals(actor.getId())) {
                throw new SecurityException("This pickup QR belongs to a different NGO allocation");
            }
        } else if ("DISTRIBUTION".equalsIgnoreCase(stage)) {
            if (role != UserRole.RECEIVER && role != UserRole.NGO && role != UserRole.VOLUNTEER && role != UserRole.ADMIN) {
                throw new SecurityException("Only authorized Receiver, NGO, Volunteer, or Admin personnel can verify distribution");
            }
            if (role == UserRole.NGO && allocationRef != null && allocationRef.getNgo() != null
                    && !allocationRef.getNgo().getId().equals(actor.getId())) {
                throw new SecurityException("This distribution QR belongs to a different NGO");
            }
            if (role == UserRole.RECEIVER) {
                Long assignedReceiverId = allocationRef != null && allocationRef.getReceiver() != null
                        ? allocationRef.getReceiver().getId()
                        : (requestRef != null && requestRef.getReceiver() != null ? requestRef.getReceiver().getId() : null);
                if (assignedReceiverId != null && !assignedReceiverId.equals(actor.getId())) {
                    throw new SecurityException("This distribution QR is assigned to another beneficiary");
                }
            }
        }

        qr.setStatus("USED");
        qr.setVerifiedAt(LocalDateTime.now());
        qr.setVerifiedBy(actor);
        qr.setVerificationNotes(notes != null ? notes.trim() : "Verified via QR scan");

        FoodDonation donation = qr.getDonation();
        FoodAllocation allocation = qr.getAllocation();
        FoodRequest foodRequest = qr.getFoodRequest();

        if ("PICKUP".equalsIgnoreCase(stage)) {
            if (allocation != null) {
                allocation.setDistributionStatus("COLLECTED");
                allocation.setCollectedAt(LocalDateTime.now());
                allocationRepository.save(allocation);
            }
            if (foodRequest != null && "APPROVED".equalsIgnoreCase(foodRequest.getStatus())) {
                foodRequest.setStatus("COLLECTED");
                requestRepository.save(foodRequest);
            }
            if (donation.getQuantity() != null && donation.getQuantity() <= 0) {
                donation.setStatus("COLLECTED");
                donationRepository.save(donation);
            }

            if (donation.getDonor() != null) {
                notificationService.createNotification(
                        donation.getDonor(),
                        "QR Pickup Verified: " + donation.getFoodName(),
                        String.format("Picked up by %s (%s) at %s.",
                                actor.getFullName(), actor.getRole().name(), LocalDateTime.now().toLocalTime().withNano(0)),
                        "PICKUP_COMPLETED",
                        "NORMAL",
                        null,
                        donation.getId(),
                        foodRequest != null ? foodRequest.getId() : null);
            }
        } else if ("DISTRIBUTION".equalsIgnoreCase(stage)) {
            if (allocation != null) {
                allocation.setDistributionStatus("DISTRIBUTED");
                allocation.setDistributedAt(LocalDateTime.now());
                allocationRepository.save(allocation);
            }
            if (foodRequest != null) {
                foodRequest.setStatus("DISTRIBUTED");
                requestRepository.save(foodRequest);
            }
            if (donation.getQuantity() != null && donation.getQuantity() <= 0) {
                donation.setStatus("DISTRIBUTED");
                donationRepository.save(donation);
            }

            if (donation.getDonor() != null) {
                notificationService.createNotification(
                        donation.getDonor(),
                        "Food Distributed: " + donation.getFoodName(),
                        "Distribution verified via QR code. Surplus food has reached beneficiaries!",
                        "PICKUP_COMPLETED",
                        "NORMAL",
                        null,
                        donation.getId(),
                        null);
            }
            if (allocation != null && allocation.getNgo() != null) {
                notificationService.createNotification(
                        allocation.getNgo(),
                        "Distribution Confirmed: " + donation.getFoodName(),
                        "Beneficiary QR distribution verification recorded.",
                        "PICKUP_COMPLETED",
                        "NORMAL",
                        null,
                        donation.getId(),
                        null);
            }
        }

        return qrRepository.save(qr);
    }

    @Transactional(readOnly = true)
    public List<QrVerification> getHistoryForDonation(Long donationId) {
        return qrRepository.findByDonationIdOrderByCreatedAtDesc(donationId);
    }

    @Transactional(readOnly = true)
    public List<QrVerification> getHistoryForDonationAuthorized(Long donationId, User actor) {
        FoodDonation donation = donationRepository.findById(donationId)
                .orElseThrow(() -> new RuntimeException("Food donation not found"));

        boolean isAdmin = actor.getRole() == UserRole.ADMIN;
        boolean isDonor = donation.getDonor() != null && donation.getDonor().getId().equals(actor.getId());
        boolean isAssignedNgo = allocationRepository.findByDonationIdOrderByAllocatedAtDesc(donationId)
                .stream()
                .anyMatch(a -> (a.getNgo() != null && a.getNgo().getId().equals(actor.getId()))
                        || (a.getReceiver() != null && a.getReceiver().getId().equals(actor.getId())));
        boolean isAssignedReceiver = requestRepository.findByDonationId(donationId)
                .stream()
                .anyMatch(r -> r.getReceiver() != null && r.getReceiver().getId().equals(actor.getId()));

        if (!isAdmin && !isDonor && !isAssignedNgo && !isAssignedReceiver) {
            throw new SecurityException("Not authorized to view QR tokens for this donation");
        }
        return qrRepository.findByDonationIdOrderByCreatedAtDesc(donationId);
    }

    @Transactional(readOnly = true)
    public List<QrVerification> getHistoryForUser(User actor) {
        if (actor.getRole() == UserRole.ADMIN) {
            return getAllVerifications();
        }
        if (actor.getRole() == UserRole.DONOR) {
            return getHistoryForDonor(actor.getId());
        }
        Long actorId = actor.getId();
        return qrRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(q -> (q.getVerifiedBy() != null && q.getVerifiedBy().getId().equals(actorId))
                        || (q.getAllocation() != null && q.getAllocation().getNgo() != null && q.getAllocation().getNgo().getId().equals(actorId))
                        || (q.getAllocation() != null && q.getAllocation().getReceiver() != null && q.getAllocation().getReceiver().getId().equals(actorId))
                        || (q.getFoodRequest() != null && q.getFoodRequest().getReceiver() != null && q.getFoodRequest().getReceiver().getId().equals(actorId)))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<QrVerification> getHistoryForDonor(Long donorId) {
        return qrRepository.findByDonation_Donor_IdOrderByCreatedAtDesc(donorId);
    }

    @Transactional(readOnly = true)
    public List<QrVerification> getAllVerifications() {
        return qrRepository.findAllByOrderByCreatedAtDesc();
    }

    public Map<String, Object> toMap(QrVerification qr) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", qr.getId());
        map.put("token", qr.getToken());
        map.put("stage", qr.getStage());
        map.put("status", qr.getStatus());
        map.put("expiresAt", qr.getExpiresAt());
        map.put("createdAt", qr.getCreatedAt());
        map.put("verifiedAt", qr.getVerifiedAt());
        map.put("verificationNotes", qr.getVerificationNotes());
        map.put("donationId", qr.getDonation() != null ? qr.getDonation().getId() : null);
        map.put("foodName", qr.getDonation() != null ? qr.getDonation().getFoodName() : null);
        map.put("quantity", qr.getDonation() != null ? qr.getDonation().getQuantity() : null);
        map.put("unit", qr.getDonation() != null ? qr.getDonation().getUnit() : null);
        map.put("requestId", qr.getFoodRequest() != null ? qr.getFoodRequest().getId() : null);
        map.put("allocationId", qr.getAllocation() != null ? qr.getAllocation().getId() : null);
        map.put("verifiedByName", qr.getVerifiedBy() != null ? qr.getVerifiedBy().getFullName() : null);
        map.put("verifiedByRole", qr.getVerifiedBy() != null ? qr.getVerifiedBy().getRole().name() : null);
        return map;
    }
}
