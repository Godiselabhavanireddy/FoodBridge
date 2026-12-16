package com.foodbridge.controller;

import com.foodbridge.repository.FoodDonationRepository;
import com.foodbridge.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class HealthController {

    private final FoodDonationRepository donationRepository;
    private final UserRepository userRepository;

    public HealthController(
            FoodDonationRepository donationRepository,
            UserRepository userRepository) {
        this.donationRepository = donationRepository;
        this.userRepository = userRepository;
    }

    @GetMapping("/api/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "UP");
        body.put("application", "FoodBridge");
        body.put("timestamp", Instant.now().toString());
        body.put("database", "CONNECTED");
        body.put("totalUsers", userRepository.count());
        body.put("totalDonations", donationRepository.count());
        return ResponseEntity.ok(body);
    }
}
