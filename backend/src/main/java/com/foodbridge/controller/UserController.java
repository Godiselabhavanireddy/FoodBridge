package com.foodbridge.controller;

import com.foodbridge.dto.UserProfileRequest;
import com.foodbridge.entity.User;
import com.foodbridge.repository.UserRepository;
import com.foodbridge.service.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/user")
@CrossOrigin(origins = "http://localhost:5173")
public class UserController {

    private final UserService userService;
    private final UserRepository userRepository;

    public UserController(UserService userService, UserRepository userRepository) {
        this.userService = userService;
        this.userRepository = userRepository;
    }

    public static Map<String, Object> toProfileMap(User user) {
        Map<String, Object> map = new HashMap<>();
        map.put("userId", user.getId());
        map.put("fullName", user.getFullName());
        map.put("email", user.getEmail());
        map.put("phone", user.getPhone());
        map.put("role", user.getRole().name());
        map.put("verified", user.isVerified());
        map.put("enabled", user.isEnabled());
        map.put("city", user.getCity());
        map.put("locality", user.getLocality());
        map.put("latitude", user.getLatitude());
        map.put("longitude", user.getLongitude());
        map.put("serviceRadiusKm", user.getServiceRadiusKm());
        map.put("organizationName", user.getOrganizationName());
        map.put("registrationNumber", user.getRegistrationNumber());
        map.put("volunteerCapacity", user.getVolunteerCapacity());
        map.put("notificationsEnabled", user.isNotificationsEnabled());
        map.put("pushEnabled", user.isPushEnabled());
        map.put("createdAt", user.getCreatedAt());
        return map;
    }

    @GetMapping("/profile")
    public ResponseEntity<Map<String, Object>> getProfile(Authentication authentication) {
        User principal = (User) authentication.getPrincipal();
        User fresh = userRepository.findById(principal.getId()).orElse(principal);
        Map<String, Object> res = toProfileMap(fresh);
        res.put("message", "Profile accessed successfully");
        return ResponseEntity.ok(res);
    }

    @PutMapping("/profile")
    public ResponseEntity<Map<String, Object>> updateProfile(
            @RequestBody UserProfileRequest request,
            Authentication authentication) {
        User principal = (User) authentication.getPrincipal();
        User updated = userService.updateProfile(principal.getId(), request);
        Map<String, Object> res = toProfileMap(updated);
        res.put("message", "Profile updated successfully");
        return ResponseEntity.ok(res);
    }
}
