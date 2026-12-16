package com.foodbridge.controller;

import com.foodbridge.entity.*;
import com.foodbridge.repository.*;
import com.foodbridge.service.NgoService;
import com.foodbridge.service.NotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@CrossOrigin(origins = "http://localhost:5173")
public class AdminController {

    private final UserRepository userRepository;
    private final FoodDonationRepository donationRepository;
    private final FoodRequestRepository requestRepository;
    private final FoodAllocationRepository allocationRepository;
    private final NotificationRepository notificationRepository;
    private final AccountReportRepository reportRepository;
    private final NotificationService notificationService;
    private final NgoService ngoService;

    public AdminController(
            UserRepository userRepository,
            FoodDonationRepository donationRepository,
            FoodRequestRepository requestRepository,
            FoodAllocationRepository allocationRepository,
            NotificationRepository notificationRepository,
            AccountReportRepository reportRepository,
            NotificationService notificationService,
            NgoService ngoService) {
        this.userRepository = userRepository;
        this.donationRepository = donationRepository;
        this.requestRepository = requestRepository;
        this.allocationRepository = allocationRepository;
        this.notificationRepository = notificationRepository;
        this.reportRepository = reportRepository;
        this.notificationService = notificationService;
        this.ngoService = ngoService;
    }

    @GetMapping("/api/admin/overview")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> getOverview() {
        List<FoodDonation> allDonations = donationRepository.findAll();
        List<FoodRequest> allRequests = requestRepository.findAll();
        List<FoodAllocation> allAllocations = allocationRepository.findAll();
        List<Notification> allNotifications = notificationRepository.findAll();

        LocalDateTime now = LocalDateTime.now();

        double totalDonatedVolume = allDonations.stream()
                .mapToDouble(d -> d.getInitialQuantity() != null
                        ? d.getInitialQuantity()
                        : (d.getQuantity() != null ? d.getQuantity() : 0.0))
                .sum();
        double requestRescuedVolume = allRequests.stream()
                .filter(r -> "APPROVED".equalsIgnoreCase(r.getStatus())
                        || "COLLECTED".equalsIgnoreCase(r.getStatus())
                        || "DISTRIBUTED".equalsIgnoreCase(r.getStatus())
                        || "COMPLETED".equalsIgnoreCase(r.getStatus()))
                .mapToDouble(r -> r.getRequestedQuantity() != null ? r.getRequestedQuantity() : 0.0)
                .sum();
        double allocatedQuantity = allAllocations.stream()
                .mapToDouble(a -> a.getAllocatedQuantity() != null ? a.getAllocatedQuantity() : 0.0)
                .sum();
        double rescuedVolume = Math.max(requestRescuedVolume + allocatedQuantity, totalDonatedVolume);

        long wsDelivered = allNotifications.stream().filter(Notification::isDeliveredViaWebSocket).count();
        long readCount = allNotifications.stream().filter(Notification::isRead).count();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalDonors", userRepository.countByRole(UserRole.DONOR));
        stats.put("totalNgos", userRepository.countByRole(UserRole.NGO));
        stats.put("totalReceivers", userRepository.countByRole(UserRole.RECEIVER));
        stats.put("totalVolunteers", userRepository.countByRole(UserRole.VOLUNTEER));
        stats.put("pendingNgoVerifications", userRepository.findByRoleAndVerifiedFalse(UserRole.NGO).size());
        stats.put("reportedAccounts", userRepository.findByReportedTrue().size());
        stats.put("totalDonations", allDonations.size());
        stats.put("availableDonations", allDonations.stream().filter(d ->
                "AVAILABLE".equalsIgnoreCase(d.getStatus())
                        && (d.getExpiryAt() == null || d.getExpiryAt().isAfter(now))).count());
        stats.put("completedDonations", allDonations.stream().filter(d ->
                "COMPLETED".equalsIgnoreCase(d.getStatus())
                        || "COLLECTED".equalsIgnoreCase(d.getStatus())
                        || "DISTRIBUTED".equalsIgnoreCase(d.getStatus())).count());
        stats.put("totalRequests", allRequests.size());
        stats.put("approvedRequests", allRequests.stream().filter(r -> "APPROVED".equalsIgnoreCase(r.getStatus())).count());
        stats.put("rejectedRequests", allRequests.stream().filter(r -> "REJECTED".equalsIgnoreCase(r.getStatus())).count());
        stats.put("totalAllocations", allAllocations.size());
        stats.put("distributedAllocations", allAllocations.stream().filter(a -> "DISTRIBUTED".equalsIgnoreCase(a.getDistributionStatus())).count());
        stats.put("totalFoodVolume", Math.round(totalDonatedVolume * 100.0) / 100.0);
        stats.put("estimatedMealsSaved", Math.round(rescuedVolume * 2.5));
        stats.put("co2AvoidedKg", Math.round(rescuedVolume * 2.5 * 10.0) / 10.0);
        stats.put("totalNotifications", allNotifications.size());
        stats.put("wsDeliveredNotifications", wsDelivered);
        stats.put("readNotifications", readCount);
        stats.put("openReports", reportRepository.findByStatusOrderByCreatedAtDesc("OPEN").size());
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/api/admin/users")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getAllUsers() {
        return ResponseEntity.ok(
                userRepository.findAll().stream()
                        .map(u -> {
                            Map<String, Object> m = UserController.toProfileMap(u);
                            m.put("reported", u.isReported());
                            m.put("reportReason", u.getReportReason());
                            return m;
                        })
                        .collect(Collectors.toList()));
    }

    @PutMapping("/api/admin/users/{id}/verify-ngo")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> verifyNgo(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User not found"));
        boolean verified = body != null && body.get("verified") != null
                ? Boolean.parseBoolean(body.get("verified").toString())
                : !user.isVerified();
        user.setVerified(verified);
        User saved = userRepository.save(user);

        notificationService.createNotification(
                saved,
                verified ? "NGO Account Verified" : "NGO Verification Updated",
                verified
                        ? "Your NGO account is now verified! You will receive priority surplus alerts and can coordinate pickups."
                        : "Your NGO verification status was changed by an administrator.",
                "SYSTEM",
                "URGENT",
                null,
                null,
                null);

        return ResponseEntity.ok(UserController.toProfileMap(saved));
    }

    @PutMapping("/api/admin/users/{id}/toggle-status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> toggleUserStatus(@PathVariable Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User not found"));
        if (user.getRole() == UserRole.ADMIN) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cannot disable an Admin account"));
        }
        user.setEnabled(!user.isEnabled());
        User saved = userRepository.save(user);
        return ResponseEntity.ok(UserController.toProfileMap(saved));
    }

    @GetMapping("/api/admin/donations")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getAllDonations() {
        return ResponseEntity.ok(
                donationRepository.findAll().stream().map(d -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", d.getId());
                    m.put("foodName", d.getFoodName());
                    m.put("category", d.getCategory());
                    m.put("quantity", d.getQuantity());
                    m.put("initialQuantity", d.getInitialQuantity() != null ? d.getInitialQuantity() : d.getQuantity());
                    m.put("unit", d.getUnit());
                    m.put("status", d.getStatus());
                    m.put("city", d.getCity());
                    m.put("pickupAddress", d.getPickupAddress());
                    m.put("expiryAt", d.getExpiryAt());
                    m.put("createdAt", d.getCreatedAt());
                    m.put("donorId", d.getDonor() != null ? d.getDonor().getId() : null);
                    m.put("donorName", d.getDonor() != null ? d.getDonor().getFullName() : "Donor");
                    return m;
                }).collect(Collectors.toList()));
    }

    @GetMapping("/api/admin/requests")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getAllRequests() {
        return ResponseEntity.ok(
                requestRepository.findAll().stream().map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", r.getId());
                    m.put("foodName", r.getDonation().getFoodName());
                    m.put("donorName", r.getDonation().getDonor() != null ? r.getDonation().getDonor().getFullName() : "");
                    m.put("receiverName", r.getReceiver() != null ? r.getReceiver().getFullName() : "");
                    m.put("receiverRole", r.getReceiver() != null ? r.getReceiver().getRole().name() : "");
                    m.put("requestedQuantity", r.getRequestedQuantity());
                    m.put("unit", r.getDonation().getUnit());
                    m.put("status", r.getStatus());
                    m.put("requestedAt", r.getRequestedAt());
                    return m;
                }).collect(Collectors.toList()));
    }

    @GetMapping("/api/admin/allocations")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getAllAllocations() {
        return ResponseEntity.ok(
                allocationRepository.findAllByOrderByAllocatedAtDesc().stream()
                        .map(a -> ngoService.toAllocationMap(a, List.of()))
                        .collect(Collectors.toList()));
    }

    @GetMapping("/api/admin/notifications")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getRecentNotifications() {
        return ResponseEntity.ok(
                notificationRepository.findAll().stream()
                        .sorted(Comparator.comparing(Notification::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                        .limit(50)
                        .map(n -> {
                            Map<String, Object> m = new LinkedHashMap<>();
                            m.put("id", n.getId());
                            m.put("recipient", n.getUser() != null ? n.getUser().getFullName() : "User");
                            m.put("recipientRole", n.getUser() != null ? n.getUser().getRole().name() : "");
                            m.put("title", n.getTitle());
                            m.put("type", n.getType());
                            m.put("priority", n.getPriority());
                            m.put("deliveredViaWebSocket", n.isDeliveredViaWebSocket());
                            m.put("read", n.isRead());
                            m.put("createdAt", n.getCreatedAt());
                            return m;
                        })
                        .collect(Collectors.toList()));
    }

    @GetMapping("/api/admin/reports")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getAccountReports() {
        return ResponseEntity.ok(
                reportRepository.findAllByOrderByCreatedAtDesc().stream().map(rep -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rep.getId());
                    m.put("reportedUserId", rep.getReportedUser().getId());
                    m.put("reportedUserName", rep.getReportedUser().getFullName());
                    m.put("reportedUserEmail", rep.getReportedUser().getEmail());
                    m.put("reportedUserRole", rep.getReportedUser().getRole().name());
                    m.put("reportedUserEnabled", rep.getReportedUser().isEnabled());
                    m.put("reporterName", rep.getReporter() != null ? rep.getReporter().getFullName() : "System");
                    m.put("reason", rep.getReason());
                    m.put("status", rep.getStatus());
                    m.put("createdAt", rep.getCreatedAt());
                    return m;
                }).collect(Collectors.toList()));
    }

    @PutMapping("/api/admin/reports/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateReportStatus(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        AccountReport report = reportRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Report not found"));
        String status = body.get("status") != null ? body.get("status").toString().toUpperCase() : "RESOLVED";
        report.setStatus(status);
        reportRepository.save(report);

        if ("RESOLVED".equals(status) && body.get("disableAccount") != null
                && Boolean.parseBoolean(body.get("disableAccount").toString())) {
            User reportedUser = report.getReportedUser();
            if (reportedUser.getRole() != UserRole.ADMIN) {
                reportedUser.setEnabled(false);
                userRepository.save(reportedUser);
            }
        }

        User reportedUser = report.getReportedUser();
        if (reportedUser != null && reportRepository.countByReportedUserIdAndStatus(reportedUser.getId(), "OPEN") == 0) {
            reportedUser.setReported(false);
            if ("DISMISSED".equals(status)) {
                reportedUser.setReportReason(null);
            }
            userRepository.save(reportedUser);
        }
        return ResponseEntity.ok(Map.of("message", "Report updated", "status", status));
    }

    @PostMapping("/api/reports")
    public ResponseEntity<?> submitReport(
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        User reporter = (User) authentication.getPrincipal();
        Long targetUserId;
        try {
            targetUserId = body != null && body.get("reportedUserId") != null
                    ? Long.valueOf(body.get("reportedUserId").toString())
                    : null;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Invalid reportedUserId");
        }
        String reason = body != null && body.get("reason") != null ? body.get("reason").toString().trim() : "";
        if (targetUserId == null || reason.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "reportedUserId and reason are required"));
        }
        if (targetUserId.equals(reporter.getId())) {
            throw new IllegalArgumentException("You cannot report your own account");
        }
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new NoSuchElementException("Reported user not found"));
        if (target.getRole() == UserRole.ADMIN) {
            throw new IllegalArgumentException("Administrator accounts cannot be reported");
        }
        target.setReported(true);
        target.setReportReason(reason);
        userRepository.save(target);

        AccountReport report = new AccountReport();
        report.setReportedUser(target);
        report.setReporter(reporter);
        report.setReason(reason);
        report.setStatus("OPEN");
        reportRepository.save(report);

        return ResponseEntity.ok(Map.of("message", "Account report submitted for admin review"));
    }
}
