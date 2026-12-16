package com.foodbridge.dto;

import java.time.LocalDateTime;

public class FoodRequestResponse {

    private Long id;
    private Long donationId;
    private String foodName;
    private String category;
    private String donorName;
    private String donorPhone;
    private String receiverName;
    private String receiverPhone;
    private String receiverRole;
    private String pickupAddress;
    private String city;
    private String locality;
    private Double latitude;
    private Double longitude;
    private LocalDateTime expiryAt;
    private LocalDateTime requestedAt;
    private Double requestedQuantity;
    private String unit;
    private String status;
    private String message;
    private String pickupQrToken;
    private String pickupQrStatus;
    private Long donorId;
    private Long receiverId;

    public FoodRequestResponse() {
    }

    public FoodRequestResponse(
            Long id,
            Long donationId,
            String foodName,
            String category,
            String donorName,
            String donorPhone,
            String receiverName,
            String receiverPhone,
            String receiverRole,
            String pickupAddress,
            String city,
            String locality,
            Double latitude,
            Double longitude,
            LocalDateTime expiryAt,
            LocalDateTime requestedAt,
            Double requestedQuantity,
            String unit,
            String status,
            String message) {

        this.id = id;
        this.donationId = donationId;
        this.foodName = foodName;
        this.category = category;
        this.donorName = donorName;
        this.donorPhone = donorPhone;
        this.receiverName = receiverName;
        this.receiverPhone = receiverPhone;
        this.receiverRole = receiverRole;
        this.pickupAddress = pickupAddress;
        this.city = city;
        this.locality = locality;
        this.latitude = latitude;
        this.longitude = longitude;
        this.expiryAt = expiryAt;
        this.requestedAt = requestedAt;
        this.requestedQuantity = requestedQuantity;
        this.unit = unit;
        this.status = status;
        this.message = message;
    }

    public Long getId() {
        return id;
    }

    public Long getDonationId() {
        return donationId;
    }

    public String getFoodName() {
        return foodName;
    }

    public String getCategory() {
        return category;
    }

    public String getDonorName() {
        return donorName;
    }

    public String getDonorPhone() {
        return donorPhone;
    }

    public String getReceiverName() {
        return receiverName;
    }

    public String getReceiverPhone() {
        return receiverPhone;
    }

    public String getReceiverRole() {
        return receiverRole;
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

    public LocalDateTime getExpiryAt() {
        return expiryAt;
    }

    public LocalDateTime getRequestedAt() {
        return requestedAt;
    }

    public Double getRequestedQuantity() {
        return requestedQuantity;
    }

    public String getUnit() {
        return unit;
    }

    public String getStatus() {
        return status;
    }

    public String getMessage() {
        return message;
    }

    public String getPickupQrToken() {
        return pickupQrToken;
    }

    public void setPickupQrToken(String pickupQrToken) {
        this.pickupQrToken = pickupQrToken;
    }

    public String getPickupQrStatus() {
        return pickupQrStatus;
    }

    public void setPickupQrStatus(String pickupQrStatus) {
        this.pickupQrStatus = pickupQrStatus;
    }

    public Long getDonorId() {
        return donorId;
    }

    public void setDonorId(Long donorId) {
        this.donorId = donorId;
    }

    public Long getReceiverId() {
        return receiverId;
    }

    public void setReceiverId(Long receiverId) {
        this.receiverId = receiverId;
    }
}
