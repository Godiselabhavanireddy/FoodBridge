package com.foodbridge.dto;

import java.time.LocalDateTime;

public class NotificationResponse {

    private Long id;
    private String title;
    private String message;
    private String type;
    private String priority;
    private String actionUrl;
    private boolean deliveredViaWebSocket;
    private boolean read;
    private Long relatedDonationId;
    private Long relatedRequestId;
    private LocalDateTime createdAt;

    public NotificationResponse() {
    }

    public NotificationResponse(
            Long id,
            String title,
            String message,
            String type,
            String priority,
            String actionUrl,
            boolean deliveredViaWebSocket,
            boolean read,
            Long relatedDonationId,
            Long relatedRequestId,
            LocalDateTime createdAt) {
        this.id = id;
        this.title = title;
        this.message = message;
        this.type = type;
        this.priority = priority;
        this.actionUrl = actionUrl;
        this.deliveredViaWebSocket = deliveredViaWebSocket;
        this.read = read;
        this.relatedDonationId = relatedDonationId;
        this.relatedRequestId = relatedRequestId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public String getMessage() {
        return message;
    }

    public String getType() {
        return type;
    }

    public String getPriority() {
        return priority;
    }

    public String getActionUrl() {
        return actionUrl;
    }

    public boolean isDeliveredViaWebSocket() {
        return deliveredViaWebSocket;
    }

    public boolean isRead() {
        return read;
    }

    public Long getRelatedDonationId() {
        return relatedDonationId;
    }

    public Long getRelatedRequestId() {
        return relatedRequestId;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
