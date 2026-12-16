package com.foodbridge.controller;

import com.foodbridge.dto.FoodDonationRequest;
import com.foodbridge.dto.FoodDonationResponse;
import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.User;
import com.foodbridge.service.FoodDonationService;
import com.foodbridge.service.NgoService;
import com.foodbridge.util.GeoUtils;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/donations")
@CrossOrigin(origins = "http://localhost:5173")
public class FoodDonationController {

    private final FoodDonationService foodDonationService;
    private final NgoService ngoService;

    public FoodDonationController(
            FoodDonationService foodDonationService,
            NgoService ngoService) {
        this.foodDonationService = foodDonationService;
        this.ngoService = ngoService;
    }

    private FoodDonationResponse convertToResponse(
            FoodDonation donation,
            Double userLat,
            Double userLng) {

        Double distanceKm = GeoUtils.calculateDistanceKm(
                userLat,
                userLng,
                donation.getLatitude(),
                donation.getLongitude());

        Double initialQty = donation.getInitialQuantity() != null
                ? donation.getInitialQuantity()
                : donation.getQuantity();

        return new FoodDonationResponse(
                donation.getId(),
                donation.getFoodName(),
                donation.getCategory(),
                donation.getQuantity(),
                initialQty,
                donation.getUnit(),
                donation.getPreparedAt(),
                donation.getExpiryAt(),
                donation.getCreatedAt(),
                donation.getPickupAddress(),
                donation.getCity(),
                donation.getLocality(),
                donation.getLatitude(),
                donation.getLongitude(),
                distanceKm,
                donation.getImageUrl(),
                donation.getDescription(),
                donation.getStatus(),
                donation.getDonor() != null ? donation.getDonor().getId() : null,
                donation.getDonor() != null ? donation.getDonor().getFullName() : "Food Donor",
                donation.getDonor() != null ? donation.getDonor().getPhone() : null);
    }

    @PostMapping
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<?> createDonation(
            @RequestBody FoodDonationRequest request,
            Authentication authentication) {

        try {
            User donor = (User) authentication.getPrincipal();
            FoodDonation donation = foodDonationService.createDonation(request, donor);

            return ResponseEntity
                    .status(HttpStatus.CREATED)
                    .body(Map.of(
                            "message", "Food donation created successfully",
                            "donationId", donation.getId(),
                            "foodName", donation.getFoodName(),
                            "quantity", donation.getQuantity(),
                            "status", donation.getStatus()));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", exception.getMessage()));
        }
    }

    @GetMapping("/available")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<FoodDonationResponse>> getAvailableDonations(
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng,
            @RequestParam(required = false) Double radiusKm,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String sortBy) {

        List<FoodDonationResponse> responses =
                foodDonationService
                        .getNearbyAvailableDonations(lat, lng, radiusKm, category, sortBy)
                        .stream()
                        .map(d -> convertToResponse(d, lat, lng))
                        .collect(Collectors.toList());

        return ResponseEntity.ok(responses);
    }

    @GetMapping("/my-donations")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<List<FoodDonationResponse>> getMyDonations(
            Authentication authentication) {

        User donor = (User) authentication.getPrincipal();
        List<FoodDonationResponse> responses =
                foodDonationService.getDonationsByDonor(donor.getId())
                        .stream()
                        .map(d -> convertToResponse(d, null, null))
                        .collect(Collectors.toList());

        return ResponseEntity.ok(responses);
    }

    @GetMapping("/my-allocations")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<List<Map<String, Object>>> getMyDonationAllocations(
            Authentication authentication) {
        User donor = (User) authentication.getPrincipal();
        return ResponseEntity.ok(ngoService.getDonorAllocations(donor.getId()));
    }

    @PutMapping("/{id}/complete")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<?> completeDonation(
            @PathVariable Long id,
            Authentication authentication) {

        try {
            User donor = (User) authentication.getPrincipal();
            FoodDonation updated = foodDonationService.updateDonorDonationStatus(
                    id, donor.getId(), "COMPLETED");
            return ResponseEntity.ok(convertToResponse(updated, null, null));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", ex.getMessage()));
        }
    }

    @PutMapping("/{id}/cancel")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<?> cancelDonation(
            @PathVariable Long id,
            Authentication authentication) {

        try {
            User donor = (User) authentication.getPrincipal();
            FoodDonation updated = foodDonationService.updateDonorDonationStatus(
                    id, donor.getId(), "UNAVAILABLE");
            return ResponseEntity.ok(convertToResponse(updated, null, null));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", ex.getMessage()));
        }
    }
}
