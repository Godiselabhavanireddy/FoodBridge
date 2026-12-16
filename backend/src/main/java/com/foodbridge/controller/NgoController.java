package com.foodbridge.controller;

import com.foodbridge.entity.User;
import com.foodbridge.entity.VolunteerMember;
import com.foodbridge.service.NgoService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@CrossOrigin(origins = "http://localhost:5173")
public class NgoController {

    private final NgoService ngoService;

    public NgoController(NgoService ngoService) {
        this.ngoService = ngoService;
    }

    @PostMapping("/api/ngo/donations/{donationId}/accept")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> acceptDonation(
            @PathVariable Long donationId,
            @RequestBody(required = false) Map<String, Object> body,
            Authentication authentication) {
        try {
            User ngo = (User) authentication.getPrincipal();
            Double quantity = body != null && body.get("quantity") != null
                    ? Double.valueOf(body.get("quantity").toString())
                    : null;
            String notes = body != null && body.get("notes") != null
                    ? body.get("notes").toString()
                    : null;
            return ResponseEntity.ok(ngoService.acceptDonation(donationId, quantity, notes, ngo));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @PostMapping("/api/ngo/donations/{donationId}/reject")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> rejectDonation(
            @PathVariable Long donationId,
            @RequestBody(required = false) Map<String, Object> body,
            Authentication authentication) {
        try {
            User ngo = (User) authentication.getPrincipal();
            String reason = body != null && body.get("reason") != null
                    ? body.get("reason").toString()
                    : null;
            return ResponseEntity.ok(ngoService.rejectDonation(donationId, reason, ngo));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @GetMapping("/api/ngo/rejections")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<List<Map<String, Object>>> getNgoRejections(Authentication authentication) {
        User ngo = (User) authentication.getPrincipal();
        return ResponseEntity.ok(ngoService.getNgoRejections(ngo.getId()));
    }

    @GetMapping("/api/ngo/allocations")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<List<Map<String, Object>>> getNgoAllocations(Authentication authentication) {
        User ngo = (User) authentication.getPrincipal();
        return ResponseEntity.ok(ngoService.getNgoAllocations(ngo.getId()));
    }

    @PutMapping("/api/ngo/allocations/{allocationId}/assign")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> assignAllocation(
            @PathVariable Long allocationId,
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        try {
            User ngo = (User) authentication.getPrincipal();
            Long receiverId = body.get("receiverId") != null && !body.get("receiverId").toString().isBlank()
                    ? Long.valueOf(body.get("receiverId").toString())
                    : null;
            String beneficiaryGroup = body.get("beneficiaryGroup") != null ? body.get("beneficiaryGroup").toString() : null;
            String volunteerName = body.get("volunteerName") != null ? body.get("volunteerName").toString() : null;
            String volunteerPhone = body.get("volunteerPhone") != null ? body.get("volunteerPhone").toString() : null;

            return ResponseEntity.ok(ngoService.assignReceiverAndVolunteer(
                    allocationId, receiverId, beneficiaryGroup, volunteerName, volunteerPhone, ngo));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @PutMapping("/api/ngo/allocations/{allocationId}/status")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> updateAllocationStatus(
            @PathVariable Long allocationId,
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        try {
            User ngo = (User) authentication.getPrincipal();
            String status = body.get("status") != null ? body.get("status").toString() : "COLLECTED";
            return ResponseEntity.ok(ngoService.updateAllocationStatus(allocationId, status, ngo));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("error", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @GetMapping("/api/ngo/receivers")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<List<Map<String, Object>>> getReceiversForAllocation() {
        return ResponseEntity.ok(ngoService.getEligibleReceiversMasked());
    }

    @GetMapping("/api/ngo/volunteers")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<List<Map<String, Object>>> getVolunteers(Authentication authentication) {
        User ngo = (User) authentication.getPrincipal();
        return ResponseEntity.ok(ngoService.getVolunteers(ngo.getId()).stream().map(this::toVolunteerMap).collect(Collectors.toList()));
    }

    @PostMapping("/api/ngo/volunteers")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> addVolunteer(
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        try {
            User ngo = (User) authentication.getPrincipal();
            VolunteerMember member = ngoService.addVolunteer(
                    ngo,
                    body.get("name") != null ? body.get("name").toString() : null,
                    body.get("phone") != null ? body.get("phone").toString() : null,
                    body.get("vehicleType") != null ? body.get("vehicleType").toString() : null,
                    body.get("assignedZone") != null ? body.get("assignedZone").toString() : null);
            return ResponseEntity.ok(toVolunteerMap(member));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @PutMapping("/api/ngo/volunteers/{id}/toggle")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> toggleVolunteer(@PathVariable Long id, Authentication authentication) {
        User ngo = (User) authentication.getPrincipal();
        return ResponseEntity.ok(toVolunteerMap(ngoService.toggleVolunteerAvailability(id, ngo.getId())));
    }

    @DeleteMapping("/api/ngo/volunteers/{id}")
    @PreAuthorize("hasRole('NGO')")
    public ResponseEntity<?> deleteVolunteer(@PathVariable Long id, Authentication authentication) {
        User ngo = (User) authentication.getPrincipal();
        ngoService.deleteVolunteer(id, ngo.getId());
        return ResponseEntity.ok(Map.of("message", "Volunteer removed"));
    }

    @GetMapping("/api/receiver/allocations")
    @PreAuthorize("hasAnyRole('RECEIVER', 'NGO')")
    public ResponseEntity<List<Map<String, Object>>> getReceiverAllocations(Authentication authentication) {
        User receiver = (User) authentication.getPrincipal();
        return ResponseEntity.ok(ngoService.getReceiverAllocations(receiver.getId()));
    }

    private Map<String, Object> toVolunteerMap(VolunteerMember v) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("name", v.getName());
        m.put("phone", v.getPhone());
        m.put("vehicleType", v.getVehicleType());
        m.put("assignedZone", v.getAssignedZone());
        m.put("available", v.isAvailable());
        m.put("createdAt", v.getCreatedAt());
        return m;
    }
}
