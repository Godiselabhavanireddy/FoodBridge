package com.foodbridge.service;

import com.foodbridge.dto.RegisterRequest;
import com.foodbridge.dto.UserProfileRequest;
import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public User registerUser(RegisterRequest request) {
        if (request.getEmail() == null || request.getEmail().isBlank()) {
            throw new IllegalArgumentException("Email is required");
        }
        if (request.getFullName() == null || request.getFullName().isBlank()) {
            throw new IllegalArgumentException("Full name is required");
        }
        if (request.getPassword() == null || request.getPassword().length() < 8) {
            throw new IllegalArgumentException("Password must be at least 8 characters");
        }
        if (userRepository.existsByEmailIgnoreCase(request.getEmail().trim())) {
            throw new IllegalArgumentException("Email is already registered");
        }

        User user = new User();
        user.setFullName(request.getFullName().trim());
        user.setEmail(request.getEmail().trim().toLowerCase());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setPhone(trimOrNull(request.getPhone()));

        UserRole role = UserRole.valueOf(request.getRole().trim().toUpperCase());
        if (role == UserRole.ADMIN) {
            throw new IllegalArgumentException("Admin registration is not allowed");
        }

        user.setRole(role);
        user.setCity(trimOrNull(request.getCity()));
        user.setLocality(trimOrNull(request.getLocality()));
        user.setLatitude(request.getLatitude());
        user.setLongitude(request.getLongitude());
        user.setServiceRadiusKm(request.getServiceRadiusKm() != null ? request.getServiceRadiusKm() : 10.0);
        user.setOrganizationName(trimOrNull(request.getOrganizationName()));
        user.setRegistrationNumber(trimOrNull(request.getRegistrationNumber()));
        user.setVolunteerCapacity(request.getVolunteerCapacity() != null ? request.getVolunteerCapacity() : 5);
        user.setVerified(role != UserRole.NGO); // NGOs require Admin verification

        return userRepository.save(user);
    }

    public User loginUser(String email, String password) {
        User user = userRepository.findByEmailIgnoreCase(email.trim())
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password"));

        if (!passwordEncoder.matches(password, user.getPassword())) {
            throw new IllegalArgumentException("Invalid email or password");
        }

        if (!user.isEnabled()) {
            throw new IllegalArgumentException("Your account is disabled");
        }

        return user;
    }

    @Transactional
    public User updateProfile(Long userId, UserProfileRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (req.getFullName() != null && !req.getFullName().isBlank()) {
            user.setFullName(req.getFullName().trim());
        }
        if (req.getPhone() != null) {
            user.setPhone(trimOrNull(req.getPhone()));
        }
        if (req.getCity() != null) {
            user.setCity(trimOrNull(req.getCity()));
        }
        if (req.getLocality() != null) {
            user.setLocality(trimOrNull(req.getLocality()));
        }
        if (req.getLatitude() != null) {
            user.setLatitude(req.getLatitude());
        }
        if (req.getLongitude() != null) {
            user.setLongitude(req.getLongitude());
        }
        if (req.getServiceRadiusKm() != null && req.getServiceRadiusKm() > 0) {
            user.setServiceRadiusKm(req.getServiceRadiusKm());
        }
        if (req.getOrganizationName() != null) {
            user.setOrganizationName(trimOrNull(req.getOrganizationName()));
        }
        if (req.getRegistrationNumber() != null) {
            user.setRegistrationNumber(trimOrNull(req.getRegistrationNumber()));
        }
        if (req.getVolunteerCapacity() != null && req.getVolunteerCapacity() >= 0) {
            user.setVolunteerCapacity(req.getVolunteerCapacity());
        }
        if (req.getNotificationsEnabled() != null) {
            user.setNotificationsEnabled(req.getNotificationsEnabled());
        }
        if (req.getPushEnabled() != null) {
            user.setPushEnabled(req.getPushEnabled());
        }

        return userRepository.save(user);
    }

    private String trimOrNull(String v) {
        if (v == null) return null;
        String t = v.trim();
        return t.isEmpty() ? null : t;
    }
}
