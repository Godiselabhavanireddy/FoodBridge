
package com.foodbridge.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/roles")
public class RoleController {

    @GetMapping("/donor")
    @PreAuthorize("hasRole('DONOR')")
    public Map<String, String> donorAccess() {
        return Map.of(
                "message", "Donor access granted",
                "role", "DONOR"
        );
    }

    @GetMapping("/receiver")
    @PreAuthorize("hasRole('RECEIVER')")
    public Map<String, String> receiverAccess() {
        return Map.of(
                "message", "Receiver access granted",
                "role", "RECEIVER"
        );
    }

    @GetMapping("/ngo")
    @PreAuthorize("hasRole('NGO')")
    public Map<String, String> ngoAccess() {
        return Map.of(
                "message", "NGO access granted",
                "role", "NGO"
        );
    }

    @GetMapping("/volunteer")
    @PreAuthorize("hasRole('VOLUNTEER')")
    public Map<String, String> volunteerAccess() {
        return Map.of(
                "message", "Volunteer access granted",
                "role", "VOLUNTEER"
        );
    }

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, String> adminAccess() {
        return Map.of(
                "message", "Admin access granted",
                "role", "ADMIN"
        );
    }
}
