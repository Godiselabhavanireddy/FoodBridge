package com.foodbridge.controller;

import com.foodbridge.dto.FoodRequestResponse;
import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.FoodRequest;
import com.foodbridge.entity.QrVerification;
import com.foodbridge.entity.User;
import com.foodbridge.repository.QrVerificationRepository;
import com.foodbridge.service.FoodRequestService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/food-requests")
@CrossOrigin(origins = "http://localhost:5173")
public class FoodRequestController {

    private final FoodRequestService foodRequestService;
    private final QrVerificationRepository qrVerificationRepository;

    public FoodRequestController(
            FoodRequestService foodRequestService,
            QrVerificationRepository qrVerificationRepository) {
        this.foodRequestService = foodRequestService;
        this.qrVerificationRepository = qrVerificationRepository;
    }

    private String maskPhone(String phone, boolean reveal) {
        if (phone == null || phone.isBlank()) {
            return null;
        }
        if (reveal || phone.length() <= 4) {
            return phone;
        }
        return "******" + phone.substring(phone.length() - 4);
    }

    private FoodRequestResponse convertToResponse(FoodRequest request, boolean maskReceiverContact) {
        FoodDonation donation = request.getDonation();
        User donor = donation.getDonor();
        User receiver = request.getReceiver();
        boolean isApprovedOrDone = "APPROVED".equalsIgnoreCase(request.getStatus())
                || "COLLECTED".equalsIgnoreCase(request.getStatus())
                || "DISTRIBUTED".equalsIgnoreCase(request.getStatus())
                || "COMPLETED".equalsIgnoreCase(request.getStatus());

        String receiverPhone = receiver != null
                ? maskPhone(receiver.getPhone(), !maskReceiverContact && isApprovedOrDone)
                : null;

        FoodRequestResponse res = new FoodRequestResponse(
                request.getId(),
                donation.getId(),
                donation.getFoodName(),
                donation.getCategory(),
                donor != null ? donor.getFullName() : "Food Donor",
                donor != null ? donor.getPhone() : null,
                receiver != null ? receiver.getFullName() : "Receiver",
                receiverPhone,
                receiver != null && receiver.getRole() != null ? receiver.getRole().name() : "RECEIVER",
                donation.getPickupAddress(),
                donation.getCity(),
                donation.getLocality(),
                donation.getLatitude(),
                donation.getLongitude(),
                donation.getExpiryAt(),
                request.getRequestedAt(),
                request.getRequestedQuantity(),
                donation.getUnit(),
                request.getStatus(),
                request.getMessage());

        res.setDonorId(donor != null ? donor.getId() : null);
        res.setReceiverId(receiver != null ? receiver.getId() : null);

        if (isApprovedOrDone && qrVerificationRepository != null) {
            List<QrVerification> qrs = qrVerificationRepository.findByFoodRequestIdOrderByCreatedAtDesc(request.getId());
            for (QrVerification qr : qrs) {
                if ("PICKUP".equalsIgnoreCase(qr.getStage())) {
                    res.setPickupQrToken(qr.getToken());
                    res.setPickupQrStatus(qr.getStatus());
                    break;
                }
            }
        }

        return res;
    }

    private Map<String, Object> createResponse(String message, FoodRequest request) {
        Map<String, Object> response = new HashMap<>();
        response.put("message", message);
        response.put("requestId", request.getId());
        response.put("donationId", request.getDonation().getId());
        response.put("requestedQuantity", request.getRequestedQuantity());
        response.put("status", request.getStatus());
        User receiver = request.getReceiver();
        boolean phoneNotified = receiver != null
                && receiver.isNotificationsEnabled()
                && receiver.getPhone() != null
                && !receiver.getPhone().isBlank();
        response.put("receiverPhoneNotified", phoneNotified);
        if (phoneNotified) {
            response.put("receiverPhoneMasked", maskPhone(receiver.getPhone(), false));
        }
        return response;
    }

    @PostMapping("/{donationId}")
    @PreAuthorize("hasAnyRole('RECEIVER', 'NGO')")
    public ResponseEntity<?> createRequest(
            @PathVariable Long donationId,
            @RequestBody Map<String, Object> requestBody,
            Authentication authentication) {

        if (requestBody == null || requestBody.get("requestedQuantity") == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Requested quantity is required"));
        }

        User receiver = (User) authentication.getPrincipal();

        try {
            Double quantity = Double.valueOf(requestBody.get("requestedQuantity").toString());
            String message = requestBody.get("message") == null
                    ? ""
                    : requestBody.get("message").toString();

            FoodRequest request = foodRequestService.createRequest(
                    donationId, quantity, message, receiver);

            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(createResponse("Food request submitted successfully", request));

        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Invalid requested quantity"));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/my-requests")
    @PreAuthorize("hasAnyRole('RECEIVER', 'NGO')")
    public ResponseEntity<List<FoodRequestResponse>> getMyRequests(
            Authentication authentication) {

        User receiver = (User) authentication.getPrincipal();
        List<FoodRequestResponse> responses =
                foodRequestService.getReceiverRequests(receiver.getId())
                        .stream()
                        .map(r -> convertToResponse(r, false))
                        .collect(Collectors.toList());

        return ResponseEntity.ok(responses);
    }

    @GetMapping("/donor-requests")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<List<FoodRequestResponse>> getDonorRequests(
            Authentication authentication) {

        User donor = (User) authentication.getPrincipal();
        List<FoodRequestResponse> responses =
                foodRequestService.getDonorRequests(donor.getId())
                        .stream()
                        .map(r -> convertToResponse(r, false))
                        .collect(Collectors.toList());

        return ResponseEntity.ok(responses);
    }

    @GetMapping("/volunteer-tasks")
    @PreAuthorize("hasAnyRole('VOLUNTEER', 'ADMIN')")
    public ResponseEntity<List<FoodRequestResponse>> getVolunteerTasks() {
        List<FoodRequestResponse> responses =
                foodRequestService.getApprovedPickupTasks()
                        .stream()
                        .map(r -> convertToResponse(r, true))
                        .collect(Collectors.toList());

        return ResponseEntity.ok(responses);
    }

    @PutMapping("/{requestId}/approve")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<?> approveRequest(
            @PathVariable Long requestId,
            Authentication authentication) {

        try {
            User donor = (User) authentication.getPrincipal();
            FoodRequest request = foodRequestService.approveRequest(requestId, donor.getId());
            return ResponseEntity.ok(createResponse("Food request approved successfully", request));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/{requestId}/reject")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<?> rejectRequest(
            @PathVariable Long requestId,
            Authentication authentication) {

        try {
            User donor = (User) authentication.getPrincipal();
            FoodRequest request = foodRequestService.rejectRequest(requestId, donor.getId());
            return ResponseEntity.ok(createResponse("Food request rejected successfully", request));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/{requestId}/complete")
    @PreAuthorize("hasAnyRole('DONOR', 'RECEIVER', 'NGO', 'VOLUNTEER', 'ADMIN')")
    public ResponseEntity<?> completeRequest(
            @PathVariable Long requestId,
            Authentication authentication) {

        try {
            User actor = (User) authentication.getPrincipal();
            FoodRequest request = foodRequestService.completeRequest(requestId, actor);
            return ResponseEntity.ok(createResponse("Pickup handover completed", request));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", ex.getMessage()));
        }
    }
}
