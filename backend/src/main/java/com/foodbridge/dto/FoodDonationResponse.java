package com.foodbridge.dto;

import java.time.LocalDateTime;

public class FoodDonationResponse {

    private Long id;
    private String foodName;
    private String category;
    private Double quantity;
    private Double initialQuantity;
    private String unit;
    private LocalDateTime preparedAt;
    private LocalDateTime expiryAt;
    private LocalDateTime createdAt;
    private String pickupAddress;
    private String city;
    private String locality;
    private Double latitude;
    private Double longitude;
    private Double distanceKm;
    private String imageUrl;
    private String description;
    private String status;
    private Long donorId;
    private String donorName;
    private String donorPhone;

    public FoodDonationResponse() {
    }

    public FoodDonationResponse(
            Long id,
            String foodName,
            String category,
            Double quantity,
            Double initialQuantity,
            String unit,
            LocalDateTime preparedAt,
            LocalDateTime expiryAt,
            LocalDateTime createdAt,
            String pickupAddress,
            String city,
            String locality,
            Double latitude,
            Double longitude,
            Double distanceKm,
            String imageUrl,
            String description,
            String status,
            Long donorId,
            String donorName,
            String donorPhone) {

        this.id = id;
        this.foodName = foodName;
        this.category = category;
        this.quantity = quantity;
        this.initialQuantity = initialQuantity;
        this.unit = unit;
        this.preparedAt = preparedAt;
        this.expiryAt = expiryAt;
        this.createdAt = createdAt;
        this.pickupAddress = pickupAddress;
        this.city = city;
        this.locality = locality;
        this.latitude = latitude;
        this.longitude = longitude;
        this.distanceKm = distanceKm;
        this.imageUrl = imageUrl;
        this.description = description;
        this.status = status;
        this.donorId = donorId;
        this.donorName = donorName;
        this.donorPhone = donorPhone;
    }

    public Long getId() {
        return id;
    }

    public String getFoodName() {
        return foodName;
    }

    public String getCategory() {
        return category;
    }

    public Double getQuantity() {
        return quantity;
    }

    public Double getInitialQuantity() {
        return initialQuantity;
    }

    public String getUnit() {
        return unit;
    }

    public LocalDateTime getPreparedAt() {
        return preparedAt;
    }

    public LocalDateTime getExpiryAt() {
        return expiryAt;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public String getPickupAddress() {
        return pickupAddress;
    }

    public String getCity() {
        return city;
    }

    public String getLocality() {
        return locality;
    }

    public Double getLatitude() {
        return latitude;
    }

    public Double getLongitude() {
        return longitude;
    }

    public Double getDistanceKm() {
        return distanceKm;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public String getDescription() {
        return description;
    }

    public String getStatus() {
        return status;
    }

    public Long getDonorId() {
        return donorId;
    }

    public String getDonorName() {
        return donorName;
    }

    public String getDonorPhone() {
        return donorPhone;
    }
}
