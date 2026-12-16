package com.foodbridge.service;

import com.foodbridge.entity.*;
import com.foodbridge.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class NgoService {

    private final FoodDonationRepository donationRepository;
    private final FoodAllocationRepository allocationRepository;
    private final VolunteerMemberRepository volunteerRepository;
    private final NgoDonationRejectionRepository rejectionRepository;
    private final UserRepository userRepository;
    private final QrVerificationService qrService;
    private final NotificationService notificationService;

    public NgoService(
            FoodDonationRepository donationRepository,
            FoodAllocationRepository allocationRepository,
            VolunteerMemberRepository volunteerRepository,
            NgoDonationRejectionRepository rejectionRepository,
            UserRepository userRepository,
            QrVerificationService qrService,
            NotificationService notificationService) {
        this.donationRepository = donationRepository;
        this.allocationRepository = allocationRepository;
        this.volunteerRepository = volunteerRepository;
        this.rejectionRepository = rejectionRepository;
        this.userRepository = userRepository;
        this.qrService = qrService;
        this.notificationService = notificationService;
    }

    @Transactional
    public Map<String, Object> acceptDonation(
            Long donationId,
            Double quantity,
            String notes,
            User ngo) {

        FoodDonation donation = donationRepository.findByIdForUpdate(donationId)
                .orElseThrow(() -> new RuntimeException("Food donation not found"));

        if (!"AVAILABLE".equalsIgnoreCase(donation.getStatus())) {
            throw new IllegalArgumentException("This donation is no longer available");
        }
        if (donation.getExpiryAt() != null && donation.getExpiryAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("This donation has already expired");
        }

        double available = donation.getQuantity() != null ? donation.getQuantity() : 0.0;
        double claimQty = (quantity == null || quantity <= 0) ? available : quantity;
        if (claimQty > available || claimQty <= 0) {
            throw new IllegalArgumentException("Requested quantity exceeds available food quantity");
        }

        double remaining = Math.round((available - claimQty) * 100.0) / 100.0;
        donation.setQuantity(remaining);
        if (remaining <= 0) {
            donation.setQuantity(0.0);
            donation.setStatus("RESERVED");
        }
        donationRepository.save(donation);

        FoodAllocation allocation = new FoodAllocation();
        allocation.setDonation(donation);
        allocation.setNgo(ngo);
        allocation.setAllocatedQuantity(claimQty);
        allocation.setDistributionStatus("ACCEPTED");
        allocation.setNotes(notes);
        FoodAllocation savedAlloc = allocationRepository.save(allocation);

        // Auto-generate PICKUP QR code
        QrVerification pickupQr = qrService.generateQr(
                donation.getId(), null, savedAlloc.getId(), "PICKUP", ngo);

        notificationService.broadcastAvailabilityChange("DONATION_ACCEPTED", donation);

        if (donation.getDonor() != null) {
            notificationService.createNotification(
                    donation.getDonor(),
                    "NGO Accepted Your Donation: " + donation.getFoodName(),
                    String.format(
                            "%s accepted %s %s. Show Pickup QR token %s when their team arrives.",
                            ngo.getOrganizationName() != null ? ngo.getOrganizationName() : ngo.getFullName(),
                            claimQty,
                            donation.getUnit(),
                            pickupQr.getToken()),
                    "REQUEST_APPROVED",
                    "NORMAL",
                    null,
                    donation.getId(),
                    null);
        }

        return toAllocationMap(savedAlloc, List.of(pickupQr));
    }

    @Transactional
    public Map<String, Object> rejectDonation(Long donationId, String reason, User ngo) {
        FoodDonation donation = donationRepository.findById(donationId)
                .orElseThrow(() -> new RuntimeException("Food donation not found"));

        if (!rejectionRepository.existsByNgoIdAndDonationId(ngo.getId(), donationId)) {
            NgoDonationRejection rejection = new NgoDonationRejection();
            rejection.setNgo(ngo);
            rejection.setDonation(donation);
            rejection.setReason(reason != null && !reason.isBlank()
                    ? reason.trim()
                    : "Outside current collection capacity");
            rejectionRepository.save(rejection);
        }

        return Map.of(
                "message", "Donation declined for your NGO queue",
                "donationId", donationId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getNgoRejections(Long ngoId) {
        return rejectionRepository.findByNgoIdOrderByRejectedAtDesc(ngoId).stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("donationId", r.getDonation().getId());
            m.put("foodName", r.getDonation().getFoodName());
            m.put("category", r.getDonation().getCategory());
            m.put("quantity", r.getDonation().getQuantity());
            m.put("unit", r.getDonation().getUnit());
            m.put("city", r.getDonation().getCity());
            m.put("reason", r.getReason());
            m.put("rejectedAt", r.getRejectedAt());
            return m;
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getDonorAllocations(Long donorId) {
        List<FoodAllocation> list = allocationRepository.findByDonation_Donor_IdOrderByAllocatedAtDesc(donorId);
        List<Map<String, Object>> result = new ArrayList<>();
        for (FoodAllocation a : list) {
            result.add(toAllocationMap(a, qrService.getHistoryForDonation(a.getDonation().getId())));
        }
        return result;
    }

    @Transactional
    public Map<String, Object> assignReceiverAndVolunteer(
            Long allocationId,
            Long receiverId,
            String beneficiaryGroup,
            String volunteerName,
            String volunteerPhone,
            User ngo) {

        FoodAllocation allocation = allocationRepository.findById(allocationId)
                .orElseThrow(() -> new RuntimeException("Allocation not found"));

        if (!allocation.getNgo().getId().equals(ngo.getId())) {
            throw new SecurityException("Not authorized to manage this allocation");
        }

        User receiver = null;
        if (receiverId != null) {
            receiver = userRepository.findById(receiverId)
                    .orElseThrow(() -> new RuntimeException("Receiver not found"));
            allocation.setReceiver(receiver);
        }
        if (beneficiaryGroup != null && !beneficiaryGroup.isBlank()) {
            allocation.setBeneficiaryGroup(beneficiaryGroup.trim());
        }
        if (volunteerName != null && !volunteerName.isBlank()) {
            allocation.setAssignedVolunteerName(volunteerName.trim());
        }
        if (volunteerPhone != null) {
            allocation.setAssignedVolunteerPhone(volunteerPhone.trim());
        }
        if ("ACCEPTED".equalsIgnoreCase(allocation.getDistributionStatus())) {
            allocation.setDistributionStatus("ALLOCATED");
        }

        FoodAllocation saved = allocationRepository.save(allocation);
        QrVerification distQr = qrService.generateQr(
                saved.getDonation().getId(), null, saved.getId(), "DISTRIBUTION", ngo);

        if (receiver != null) {
            String allocMsg = String.format(
                    "%s allocated %s %s to you. Use Distribution QR %s upon collection.",
                    ngo.getOrganizationName() != null ? ngo.getOrganizationName() : ngo.getFullName(),
                    saved.getAllocatedQuantity(),
                    saved.getDonation().getUnit(),
                    distQr.getToken());
            notificationService.createNotification(
                    receiver,
                    "Food Allocated by NGO: " + saved.getDonation().getFoodName(),
                    allocMsg,
                    "REQUEST_APPROVED",
                    "URGENT",
                    null,
                    saved.getDonation().getId(),
                    null);
            notificationService.sendPhoneAlert(
                    receiver,
                    "REQUEST_ACCEPTED",
                    "FoodBridge: " + saved.getDonation().getFoodName() + " — " + allocMsg,
                    saved.getDonation().getId(),
                    null);
        }

        return toAllocationMap(saved, qrService.getHistoryForDonation(saved.getDonation().getId()));
    }

    @Transactional
    public Map<String, Object> updateAllocationStatus(Long allocationId, String status, User ngo) {
        FoodAllocation allocation = allocationRepository.findById(allocationId)
                .orElseThrow(() -> new RuntimeException("Allocation not found"));
        if (!allocation.getNgo().getId().equals(ngo.getId())) {
            throw new SecurityException("Not authorized to update this allocation");
        }

        String normalized = status != null ? status.trim().toUpperCase() : "COLLECTED";
        allocation.setDistributionStatus(normalized);
        if ("COLLECTED".equals(normalized) && allocation.getCollectedAt() == null) {
            allocation.setCollectedAt(LocalDateTime.now());
        } else if ("DISTRIBUTED".equals(normalized)) {
            if (allocation.getCollectedAt() == null) {
                allocation.setCollectedAt(LocalDateTime.now());
            }
            allocation.setDistributedAt(LocalDateTime.now());
            FoodDonation donation = allocation.getDonation();
            if (donation.getQuantity() != null && donation.getQuantity() <= 0) {
                donation.setStatus("DISTRIBUTED");
                donationRepository.save(donation);
            }
        }

        FoodAllocation saved = allocationRepository.save(allocation);
        return toAllocationMap(saved, qrService.getHistoryForDonation(saved.getDonation().getId()));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getNgoAllocations(Long ngoId) {
        List<FoodAllocation> list = allocationRepository.findByNgoIdOrderByAllocatedAtDesc(ngoId);
        List<Map<String, Object>> result = new ArrayList<>();
        for (FoodAllocation a : list) {
            result.add(toAllocationMap(a, qrService.getHistoryForDonation(a.getDonation().getId())));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getReceiverAllocations(Long receiverId) {
        List<FoodAllocation> list = allocationRepository.findByReceiverIdOrderByAllocatedAtDesc(receiverId);
        List<Map<String, Object>> result = new ArrayList<>();
        for (FoodAllocation a : list) {
            result.add(toAllocationMap(a, qrService.getHistoryForDonation(a.getDonation().getId())));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getEligibleReceiversMasked() {
        List<User> receivers = userRepository.findByRole(UserRole.RECEIVER);
        List<Map<String, Object>> out = new ArrayList<>();
        for (User r : receivers) {
            if (!r.isEnabled()) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("displayName", r.getFullName());
            m.put("city", r.getCity());
            m.put("locality", r.getLocality());
            out.add(m);
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<VolunteerMember> getVolunteers(Long ngoId) {
        return volunteerRepository.findByNgoIdOrderByCreatedAtDesc(ngoId);
    }

    @Transactional
    public VolunteerMember addVolunteer(User ngo, String name, String phone, String vehicleType, String zone) {
        if (name == null || name.isBlank() || phone == null || phone.isBlank()) {
            throw new IllegalArgumentException("Volunteer name and phone are required");
        }
        VolunteerMember member = new VolunteerMember();
        member.setNgo(ngo);
        member.setName(name.trim());
        member.setPhone(phone.trim());
        member.setVehicleType(vehicleType != null && !vehicleType.isBlank() ? vehicleType.trim() : "Two-Wheeler");
        member.setAssignedZone(zone != null ? zone.trim() : ngo.getLocality());
        member.setAvailable(true);
        return volunteerRepository.save(member);
    }

    @Transactional
    public VolunteerMember toggleVolunteerAvailability(Long id, Long ngoId) {
        VolunteerMember v = volunteerRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Volunteer member not found"));
        if (!v.getNgo().getId().equals(ngoId)) {
            throw new SecurityException("Not authorized");
        }
        v.setAvailable(!v.isAvailable());
        return volunteerRepository.save(v);
    }

    @Transactional
    public void deleteVolunteer(Long id, Long ngoId) {
        VolunteerMember v = volunteerRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Volunteer member not found"));
        if (!v.getNgo().getId().equals(ngoId)) {
            throw new SecurityException("Not authorized");
        }
        volunteerRepository.delete(v);
    }

    public Map<String, Object> toAllocationMap(FoodAllocation a, List<QrVerification> qrs) {
        FoodDonation d = a.getDonation();
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", a.getId());
        map.put("donationId", d.getId());
        map.put("foodName", d.getFoodName());
        map.put("category", d.getCategory());
        map.put("unit", d.getUnit());
        map.put("imageUrl", d.getImageUrl());
        map.put("pickupAddress", d.getPickupAddress());
        map.put("city", d.getCity());
        map.put("locality", d.getLocality());
        map.put("latitude", d.getLatitude());
        map.put("longitude", d.getLongitude());
        map.put("expiryAt", d.getExpiryAt());
        map.put("donorName", d.getDonor() != null ? d.getDonor().getFullName() : "Donor");
        map.put("ngoName", a.getNgo() != null
                ? (a.getNgo().getOrganizationName() != null ? a.getNgo().getOrganizationName() : a.getNgo().getFullName())
                : "NGO");
        map.put("receiverId", a.getReceiver() != null ? a.getReceiver().getId() : null);
        // Mask personal phone/email for privacy; show name/group label only
        map.put("receiverLabel", a.getReceiver() != null
                ? a.getReceiver().getFullName()
                : (a.getBeneficiaryGroup() != null ? a.getBeneficiaryGroup() : "Unassigned"));
        map.put("beneficiaryGroup", a.getBeneficiaryGroup());
        map.put("assignedVolunteerName", a.getAssignedVolunteerName());
        map.put("assignedVolunteerPhone", a.getAssignedVolunteerPhone());
        map.put("allocatedQuantity", a.getAllocatedQuantity());
        map.put("distributionStatus", a.getDistributionStatus());
        map.put("notes", a.getNotes());
        map.put("allocatedAt", a.getAllocatedAt());
        map.put("collectedAt", a.getCollectedAt());
        map.put("distributedAt", a.getDistributedAt());

        String pickupToken = null;
        String pickupStatus = null;
        String distToken = null;
        String distStatus = null;
        for (QrVerification q : qrs) {
            boolean matchesAlloc = q.getAllocation() == null || q.getAllocation().getId().equals(a.getId());
            if (!matchesAlloc) continue;
            if ("PICKUP".equals(q.getStage()) && pickupToken == null) {
                pickupToken = q.getToken();
                pickupStatus = q.getStatus();
            }
            if ("DISTRIBUTION".equals(q.getStage()) && distToken == null) {
                distToken = q.getToken();
                distStatus = q.getStatus();
            }
        }
        map.put("pickupQrToken", pickupToken);
        map.put("pickupQrStatus", pickupStatus);
        map.put("distributionQrToken", distToken);
        map.put("distributionQrStatus", distStatus);
        return map;
    }
}
