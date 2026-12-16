package com.foodbridge.controller;

import com.foodbridge.dto.NotificationResponse;
import com.foodbridge.entity.Notification;
import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.service.NotificationService;
import com.foodbridge.service.PhoneNotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/notifications")
@CrossOrigin(origins = "http://localhost:5173")
public class NotificationController {

    private final NotificationService notificationService;
    private final PhoneNotificationService phoneNotificationService;

    public NotificationController(
            NotificationService notificationService,
            PhoneNotificationService phoneNotificationService) {
        this.notificationService = notificationService;
        this.phoneNotificationService = phoneNotificationService;
    }

    @GetMapping
    public ResponseEntity<List<NotificationResponse>> getMyNotifications(
            Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        List<NotificationResponse> responses =
                notificationService.getUserNotifications(user)
                        .stream()
                        .map(NotificationService::toResponse)
                        .collect(Collectors.toList());
        return ResponseEntity.ok(responses);
    }

    @GetMapping("/unread-count")
    public ResponseEntity<Map<String, Long>> getUnreadCount(
            Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        return ResponseEntity.ok(
                Map.of("unreadCount", notificationService.getUnreadCount(user.getId())));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<?> markRead(
            @PathVariable Long id,
            Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Notification updated = notificationService.markAsRead(id, user.getId());
        return ResponseEntity.ok(NotificationService.toResponse(updated));
    }

    @PutMapping("/read-all")
    public ResponseEntity<Map<String, Object>> markAllRead(
            Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        int count = notificationService.markAllAsRead(user.getId());
        return ResponseEntity.ok(Map.of(
                "message", "All notifications marked as read",
                "updatedCount", count));
    }

    @GetMapping("/sms")
    public ResponseEntity<List<Map<String, Object>>> getSmsNotifications(
            Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        var logs = user.getRole() == UserRole.ADMIN
                ? phoneNotificationService.getRecentLogs()
                : phoneNotificationService.getLogsForUser(user.getId());
        return ResponseEntity.ok(
                logs.stream()
                        .map(PhoneNotificationService::toMap)
                        .collect(Collectors.toList()));
    }
}
