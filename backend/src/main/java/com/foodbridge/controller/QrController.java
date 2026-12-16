package com.foodbridge.controller;

import com.foodbridge.entity.QrVerification;
import com.foodbridge.entity.User;
import com.foodbridge.service.QrVerificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/qr")
@CrossOrigin(origins = "http://localhost:5173")
public class QrController {

    private final QrVerificationService qrService;

    public QrController(QrVerificationService qrService) {
        this.qrService = qrService;
    }

    @PostMapping("/generate")
    public ResponseEntity<?> generateQr(
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        try {
            User actor = (User) authentication.getPrincipal();
            Long donationId = body.get("donationId") != null
                    ? Long.valueOf(body.get("donationId").toString())
                    : null;
            if (donationId == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "donationId is required"));
            }
            Long requestId = body.get("requestId") != null
                    ? Long.valueOf(body.get("requestId").toString())
                    : null;
            Long allocationId = body.get("allocationId") != null
                    ? Long.valueOf(body.get("allocationId").toString())
                    : null;
            String stage = body.get("stage") != null ? body.get("stage").toString() : "PICKUP";

            QrVerification qr = qrService.generateQr(donationId, requestId, allocationId, stage, actor);
            return ResponseEntity.ok(qrService.toMap(qr));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @PostMapping("/verify")
    public ResponseEntity<?> verifyQr(
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        try {
            User actor = (User) authentication.getPrincipal();
            String token = body.get("token") != null ? body.get("token").toString() : "";
            String notes = body.get("notes") != null ? body.get("notes").toString() : null;
            QrVerification verified = qrService.verifyToken(token, notes, actor);
            Map<String, Object> res = qrService.toMap(verified);
            res.put("message", "QR verification successful (" + verified.getStage() + ")");
            return ResponseEntity.ok(res);
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @GetMapping("/donation/{donationId}")
    public ResponseEntity<?> getByDonation(
            @PathVariable Long donationId,
            Authentication authentication) {
        try {
            User actor = (User) authentication.getPrincipal();
            return ResponseEntity.ok(
                    qrService.getHistoryForDonationAuthorized(donationId, actor)
                            .stream()
                            .map(qrService::toMap)
                            .collect(Collectors.toList()));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @GetMapping("/my-history")
    public ResponseEntity<List<Map<String, Object>>> getMyHistory(Authentication authentication) {
        User actor = (User) authentication.getPrincipal();
        return ResponseEntity.ok(
                qrService.getHistoryForUser(actor)
                        .stream()
                        .map(qrService::toMap)
                        .collect(Collectors.toList()));
    }

    @GetMapping("/donor-history")
    @PreAuthorize("hasRole('DONOR')")
    public ResponseEntity<List<Map<String, Object>>> getDonorHistory(Authentication authentication) {
        User donor = (User) authentication.getPrincipal();
        return ResponseEntity.ok(
                qrService.getHistoryForDonor(donor.getId())
                        .stream()
                        .map(qrService::toMap)
                        .collect(Collectors.toList()));
    }

    @GetMapping("/all")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> getAllVerifications() {
        return ResponseEntity.ok(
                qrService.getAllVerifications()
                        .stream()
                        .map(qrService::toMap)
                        .collect(Collectors.toList()));
    }
}
