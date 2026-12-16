package com.foodbridge.controller;

import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.service.AiPredictionService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "http://localhost:5173")
public class AiController {

    private final AiPredictionService aiService;

    public AiController(AiPredictionService aiService) {
        this.aiService = aiService;
    }

    @GetMapping("/surplus-prediction")
    public ResponseEntity<Map<String, Object>> getSurplusPrediction(Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Long donorFilter = user.getRole() == UserRole.DONOR ? user.getId() : null;
        return ResponseEntity.ok(aiService.predictSurplus(donorFilter));
    }

    @GetMapping("/demand-prediction")
    public ResponseEntity<Map<String, Object>> getDemandPrediction() {
        return ResponseEntity.ok(aiService.predictDemand());
    }

    @GetMapping("/match-ngos/{donationId}")
    public ResponseEntity<List<Map<String, Object>>> matchNgos(@PathVariable Long donationId) {
        return ResponseEntity.ok(aiService.matchNgosForDonation(donationId));
    }

    @GetMapping("/priority-queue")
    public ResponseEntity<List<Map<String, Object>>> getPriorityQueue() {
        return ResponseEntity.ok(aiService.getPriorityQueue());
    }
}
