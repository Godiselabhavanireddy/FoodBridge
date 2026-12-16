package com.foodbridge.service;

import com.foodbridge.dto.FoodDonationRequest;
import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.User;
import com.foodbridge.repository.FoodDonationRepository;
import com.foodbridge.util.GeoUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class FoodDonationService {

    private final FoodDonationRepository foodDonationRepository;
    private final NotificationService notificationService;

    public FoodDonationService(
            FoodDonationRepository foodDonationRepository,
            NotificationService notificationService) {
        this.foodDonationRepository = foodDonationRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public FoodDonation createDonation(
            FoodDonationRequest request,
            User donor) {

        if (request.getFoodName() == null || request.getFoodName().isBlank()) {
            throw new IllegalArgumentException("Food name is required");
        }
        if (request.getCategory() == null || request.getCategory().isBlank()) {
            throw new IllegalArgumentException("Food category is required");
        }
        if (request.getQuantity() == null || request.getQuantity() <= 0) {
            throw new IllegalArgumentException("Quantity must be greater than zero");
        }
        if (request.getUnit() == null || request.getUnit().isBlank()) {
            throw new IllegalArgumentException("Quantity unit is required");
        }
        if (request.getExpiryAt() == null) {
            throw new IllegalArgumentException("Expiry date and time are required");
        }
        if (request.getPickupAddress() == null || request.getPickupAddress().isBlank()) {
            throw new IllegalArgumentException("Pickup address is required");
        }
        if (request.getPreparedAt() != null
                && !request.getExpiryAt().isAfter(request.getPreparedAt())) {
            throw new IllegalArgumentException("Expiry must be after preparation time");
        }
        if (!request.getExpiryAt().isAfter(LocalDateTime.now())) {
            throw new IllegalArgumentException("Food expiry time must be in the future");
        }

        FoodDonation donation = new FoodDonation();
        donation.setFoodName(request.getFoodName().trim());
        donation.setCategory(request.getCategory().trim().toUpperCase());
        donation.setQuantity(request.getQuantity());
        donation.setInitialQuantity(request.getQuantity());
        donation.setUnit(request.getUnit().trim().toUpperCase());
        donation.setPreparedAt(request.getPreparedAt());
        donation.setExpiryAt(request.getExpiryAt());
        donation.setPickupAddress(request.getPickupAddress().trim());
        donation.setCity(trimOrNull(request.getCity()));
        donation.setLocality(trimOrNull(request.getLocality()));
        donation.setLatitude(request.getLatitude());
        donation.setLongitude(request.getLongitude());
        donation.setImageUrl(trimOrNull(request.getImageUrl()));
        donation.setDescription(trimOrNull(request.getDescription()));
        donation.setStatus("AVAILABLE");
        donation.setDonor(donor);

        FoodDonation saved = foodDonationRepository.save(donation);

        notificationService.createNotification(
                donor,
                "Donation Published: " + saved.getFoodName(),
                String.format(
                        "Listed %s %s at %s. Nearby verified NGOs and receivers are being notified.",
                        saved.getQuantity(),
                        saved.getUnit(),
                        saved.getPickupAddress()),
                "DONATION_POSTED",
                saved.getId(),
                null);

        notificationService.broadcastNewDonationToNearbyUsers(saved);

        return saved;
    }

    @Transactional(readOnly = true)
    public List<FoodDonation> getAvailableDonations() {
        LocalDateTime now = LocalDateTime.now();
        return foodDonationRepository
                .findByStatusOrderByCreatedAtDesc("AVAILABLE")
                .stream()
                .filter(d -> d.getQuantity() != null && d.getQuantity() > 0)
                .filter(d -> d.getExpiryAt() != null && d.getExpiryAt().isAfter(now))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<FoodDonation> getNearbyAvailableDonations(
            Double userLat,
            Double userLng,
            Double radiusKm,
            String category,
            String sortBy) {

        List<FoodDonation> active = getAvailableDonations();

        if (category != null && !category.isBlank() && !"ALL".equalsIgnoreCase(category)) {
            String normalizedCat = category.trim().toUpperCase();
            active = active.stream()
                    .filter(d -> normalizedCat.equalsIgnoreCase(d.getCategory()))
                    .collect(Collectors.toList());
        }

        if (userLat != null && userLng != null && radiusKm != null && radiusKm > 0) {
            active = active.stream()
                    .filter(d -> {
                        Double dist = GeoUtils.calculateDistanceKm(
                                userLat, userLng, d.getLatitude(), d.getLongitude());
                        return dist == null || dist <= radiusKm;
                    })
                    .collect(Collectors.toList());
        }

        if ("EXPIRING_SOON".equalsIgnoreCase(sortBy)) {
            active.sort(Comparator.comparing(FoodDonation::getExpiryAt));
        } else if ("NEAREST".equalsIgnoreCase(sortBy) && userLat != null && userLng != null) {
            active.sort(Comparator.comparing(
                    d -> {
                        Double dist = GeoUtils.calculateDistanceKm(
                                userLat, userLng, d.getLatitude(), d.getLongitude());
                        return dist != null ? dist : Double.MAX_VALUE;
                    }));
        }

        return active;
    }

    @Transactional(readOnly = true)
    public List<FoodDonation> getDonationsByDonor(Long donorId) {
        return foodDonationRepository.findByDonorIdOrderByCreatedAtDesc(donorId);
    }

    @Transactional
    public FoodDonation updateDonorDonationStatus(
            Long donationId,
            Long donorId,
            String targetStatus) {

        FoodDonation donation = foodDonationRepository.findById(donationId)
                .orElseThrow(() -> new RuntimeException("Food donation not found"));

        if (!donation.getDonor().getId().equals(donorId)) {
            throw new SecurityException("You are not authorized to update this donation");
        }

        donation.setStatus(targetStatus);
        FoodDonation saved = foodDonationRepository.save(donation);
        notificationService.broadcastAvailabilityChange("DONATION_UPDATED", saved);
        return saved;
    }

    private String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
