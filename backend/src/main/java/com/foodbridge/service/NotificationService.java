package com.foodbridge.service;

import com.foodbridge.dto.NotificationResponse;
import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.Notification;
import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.repository.FoodDonationRepository;
import com.foodbridge.repository.NotificationRepository;
import com.foodbridge.repository.UserRepository;
import com.foodbridge.util.GeoUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

@Service
public class NotificationService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("dd MMM, h:mm a");

    private final NotificationRepository notificationRepository;
    private final FoodDonationRepository foodDonationRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private SimpMessagingTemplate messagingTemplate;

    @Autowired(required = false)
    private PhoneNotificationService phoneNotificationService;

    public NotificationService(
            NotificationRepository notificationRepository,
            FoodDonationRepository foodDonationRepository,
            UserRepository userRepository) {
        this.notificationRepository = notificationRepository;
        this.foodDonationRepository = foodDonationRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public Notification createNotification(
            User recipient,
            String title,
            String message,
            String type,
            Long donationId,
            Long requestId) {
        return createNotification(recipient, title, message, type, "NORMAL", null, donationId, requestId);
    }

    @Transactional
    public Notification createNotification(
            User recipient,
            String title,
            String message,
            String type,
            String priority,
            String actionUrl,
            Long donationId,
            Long requestId) {

        if (recipient == null) {
            return null;
        }
        if (!recipient.isEnabled() || !recipient.isNotificationsEnabled()) {
            return null;
        }

        Notification notification = new Notification();
        notification.setUser(recipient);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setType(type != null ? type : "SYSTEM");
        notification.setPriority(priority != null ? priority : "NORMAL");
        notification.setActionUrl(actionUrl);
        notification.setRead(false);
        notification.setRelatedDonationId(donationId);
        notification.setRelatedRequestId(requestId);

        Notification saved = notificationRepository.save(notification);
        pushToUserWebSocket(recipient.getId(), saved);
        return saved;
    }

    @Transactional
    public void broadcastNewDonationToNearbyUsers(FoodDonation donation) {
        if (donation == null) {
            return;
        }

        // 1. Broadcast live availability update to all connected dashboards
        if (messagingTemplate != null) {
            try {
                messagingTemplate.convertAndSend("/topic/donations/available", (Object) Map.of(
                        "event", "DONATION_ADDED",
                        "donationId", donation.getId(),
                        "foodName", donation.getFoodName(),
                        "quantity", donation.getQuantity(),
                        "unit", donation.getUnit(),
                        "city", donation.getCity() != null ? donation.getCity() : "",
                        "expiryAt", donation.getExpiryAt() != null ? donation.getExpiryAt().toString() : ""
                ));
            } catch (Exception ignored) {
                // Non-blocking broadcast
            }
        }

        // 2. Identify eligible nearby registered users (NGOs & Volunteers prioritized, then Receivers)
        if (userRepository == null) {
            return;
        }

        List<User> candidates = new ArrayList<>(userRepository.findByRoleInAndEnabledTrue(
                List.of(UserRole.NGO, UserRole.VOLUNTEER, UserRole.RECEIVER)));

        // Prioritize NGOs first, then Volunteers, then Receivers
        candidates.sort(Comparator.comparingInt(u -> {
            if (u.getRole() == UserRole.NGO) return 0;
            if (u.getRole() == UserRole.VOLUNTEER) return 1;
            return 2;
        }));

        LocalDateTime now = LocalDateTime.now();
        boolean isUrgent = donation.getExpiryAt() != null
                && Duration.between(now, donation.getExpiryAt()).toHours() <= 3;

        String locationLabel = donation.getLocality() != null
                ? donation.getLocality() + (donation.getCity() != null ? ", " + donation.getCity() : "")
                : (donation.getCity() != null ? donation.getCity() : donation.getPickupAddress());
        String availableUntil = donation.getExpiryAt() != null
                ? donation.getExpiryAt().format(TIME_FMT)
                : "Soon";

        for (User candidate : candidates) {
            if (donation.getDonor() != null && candidate.getId().equals(donation.getDonor().getId())) {
                continue;
            }
            if (!candidate.isNotificationsEnabled()) {
                continue;
            }
            if (candidate.getRole() == UserRole.NGO && !candidate.isVerified()) {
                // Still allow urgent visibility or require verified NGO? Keep verified NGOs prioritized,
                // and allow unverified NGOs only if no restriction; spec says notify eligible registered nearby users.
                continue;
            }

            Double radiusKm = candidate.getServiceRadiusKm() != null ? candidate.getServiceRadiusKm() : 10.0;
            Double dist = GeoUtils.calculateDistanceKm(
                    candidate.getLatitude(),
                    candidate.getLongitude(),
                    donation.getLatitude(),
                    donation.getLongitude());

            boolean withinRadius = dist == null
                    ? (candidate.getCity() == null || donation.getCity() == null
                        || candidate.getCity().equalsIgnoreCase(donation.getCity()))
                    : dist <= radiusKm;

            if (!withinRadius) {
                continue;
            }

            boolean alreadySent = notificationRepository.existsByUserIdAndRelatedDonationIdAndType(
                    candidate.getId(), donation.getId(), "NEW_FOOD_AVAILABLE");
            if (alreadySent) {
                continue;
            }

            String distText = dist != null ? String.format(" (%.1f km away)", dist) : "";
            String title = isUrgent
                    ? "URGENT FOOD AVAILABLE: " + donation.getFoodName()
                    : "NEW FOOD AVAILABLE: " + donation.getFoodName();

            String message = String.format(
                    "Food: %s | Quantity: %s %s | Location: %s%s | Available until: %s",
                    donation.getFoodName(),
                    donation.getQuantity(),
                    donation.getUnit(),
                    locationLabel,
                    distText,
                    availableUntil);

            createNotification(
                    candidate,
                    title,
                    message,
                    "NEW_FOOD_AVAILABLE",
                    isUrgent ? "URGENT" : "NORMAL",
                    "/available-food/" + donation.getId(),
                    donation.getId(),
                    null);

            String smsBody = String.format(
                    "FoodBridge Alert: %s (%s %s) is available at %s%s until %s. Open FoodBridge to request.",
                    donation.getFoodName(),
                    donation.getQuantity(),
                    donation.getUnit(),
                    locationLabel,
                    distText,
                    availableUntil);
            sendPhoneAlert(candidate, "FOOD_AVAILABLE", smsBody, donation.getId(), null);
        }
    }

    public void sendPhoneAlert(
            User recipient,
            String eventType,
            String message,
            Long donationId,
            Long requestId) {
        if (phoneNotificationService == null || recipient == null) {
            return;
        }
        phoneNotificationService.sendToUserPhone(recipient, eventType, message, donationId, requestId);
    }

    public void broadcastAvailabilityChange(String event, FoodDonation donation) {
        if (messagingTemplate == null || donation == null) {
            return;
        }
        try {
            messagingTemplate.convertAndSend("/topic/donations/available", (Object) Map.of(
                    "event", event,
                    "donationId", donation.getId(),
                    "status", donation.getStatus(),
                    "quantity", donation.getQuantity()
            ));
        } catch (Exception ignored) {
        }
    }

    @Transactional
    public void generateExpiryWarningsForUser(User user) {
        if (user == null || !user.isNotificationsEnabled()) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime warningThreshold = now.plusHours(2);

        List<FoodDonation> activeDonations =
                foodDonationRepository.findByStatusOrderByCreatedAtDesc("AVAILABLE");

        for (FoodDonation donation : activeDonations) {
            if (donation.getExpiryAt() == null) {
                continue;
            }
            boolean isExpiringSoon =
                    donation.getExpiryAt().isAfter(now)
                    && !donation.getExpiryAt().isAfter(warningThreshold);

            if (!isExpiringSoon) {
                continue;
            }

            boolean isDonorOwner = donation.getDonor() != null
                    && donation.getDonor().getId().equals(user.getId());
            boolean isReceiverOrNgo = user.getRole() != null
                    && ("RECEIVER".equalsIgnoreCase(user.getRole().name())
                    || "NGO".equalsIgnoreCase(user.getRole().name()));

            if (!isDonorOwner && !isReceiverOrNgo) {
                continue;
            }

            if (!isDonorOwner) {
                if (user.getRole() == UserRole.NGO && !user.isVerified()) {
                    continue;
                }
                Double radiusKm = user.getServiceRadiusKm() != null ? user.getServiceRadiusKm() : 10.0;
                Double dist = GeoUtils.calculateDistanceKm(
                        user.getLatitude(),
                        user.getLongitude(),
                        donation.getLatitude(),
                        donation.getLongitude());
                boolean withinRadius = dist == null
                        ? (user.getCity() == null || donation.getCity() == null
                            || user.getCity().equalsIgnoreCase(donation.getCity()))
                        : dist <= radiusKm;
                if (!withinRadius) {
                    continue;
                }
            }

            boolean alreadyNotified =
                    notificationRepository.existsByUserIdAndRelatedDonationIdAndType(
                            user.getId(),
                            donation.getId(),
                            "EXPIRY_WARNING");

            if (!alreadyNotified) {
                long minutesLeft = Math.max(
                        1,
                        Duration.between(now, donation.getExpiryAt()).toMinutes());

                String title = isDonorOwner
                        ? "Donation Expiring Soon: " + donation.getFoodName()
                        : "Urgent Nearby Rescue: " + donation.getFoodName();

                String message = isDonorOwner
                        ? String.format(
                                "%s (%s %s) expires in %d min. Review pending requests or coordinate pickup.",
                                donation.getFoodName(),
                                donation.getQuantity(),
                                donation.getUnit(),
                                minutesLeft)
                        : String.format(
                                "%s (%s %s) at %s expires in %d min! Request now to prevent waste.",
                                donation.getFoodName(),
                                donation.getQuantity(),
                                donation.getUnit(),
                                donation.getPickupAddress(),
                                minutesLeft);

                createNotification(
                        user,
                        title,
                        message,
                        "EXPIRY_WARNING",
                        "URGENT",
                        "/available-food/" + donation.getId(),
                        donation.getId(),
                        null);
            }
        }
    }

    @Transactional
    public List<Notification> getUserNotifications(User user) {
        generateExpiryWarningsForUser(user);
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId) {
        return notificationRepository.countByUserIdAndIsReadFalse(userId);
    }

    @Transactional
    public Notification markAsRead(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new RuntimeException("Notification not found"));

        if (!notification.getUser().getId().equals(userId)) {
            throw new SecurityException("Not authorized to update this notification");
        }

        notification.setRead(true);
        return notificationRepository.save(notification);
    }

    @Transactional
    public int markAllAsRead(Long userId) {
        List<Notification> list =
                notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
        int updated = 0;
        for (Notification n : list) {
            if (!n.isRead()) {
                n.setRead(true);
                updated++;
            }
        }
        notificationRepository.saveAll(list);
        return updated;
    }

    private void pushToUserWebSocket(Long userId, Notification n) {
        if (messagingTemplate == null || userId == null || n == null) {
            return;
        }
        try {
            NotificationResponse payload = toResponse(n);
            messagingTemplate.convertAndSend("/topic/notifications/" + userId, payload);
            n.setDeliveredViaWebSocket(true);
            notificationRepository.save(n);
        } catch (Exception ignored) {
            // Keep REST persistence intact even if no WS subscriber is active
        }
    }

    public static NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getTitle(),
                n.getMessage(),
                n.getType(),
                n.getPriority(),
                n.getActionUrl(),
                n.isDeliveredViaWebSocket(),
                n.isRead(),
                n.getRelatedDonationId(),
                n.getRelatedRequestId(),
                n.getCreatedAt());
    }
}
