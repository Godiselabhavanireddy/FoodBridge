package com.foodbridge.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/uploads")
@CrossOrigin(origins = "http://localhost:5173")
public class FileUploadController {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");
    private static final long MAX_BYTES = 5 * 1024 * 1024;
    private static final Path UPLOAD_DIR = Paths.get("uploads").toAbsolutePath().normalize();

    @PostMapping("/food-image")
    public ResponseEntity<?> uploadFoodImage(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please select an image file."));
        }
        if (file.getSize() > MAX_BYTES) {
            return ResponseEntity.badRequest().body(Map.of("error", "Image size must be 5 MB or less."));
        }

        String originalName = StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "");
        String ext = "";
        int dotIdx = originalName.lastIndexOf('.');
        if (dotIdx > 0 && dotIdx < originalName.length() - 1) {
            ext = originalName.substring(dotIdx + 1).toLowerCase();
        }
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Only JPG, PNG, or WebP images are supported."));
        }

        try {
            Files.createDirectories(UPLOAD_DIR);
            String filename = "food_" + UUID.randomUUID().toString().replace("-", "") + "." + ext;
            Path target = UPLOAD_DIR.resolve(filename).normalize();
            if (!target.startsWith(UPLOAD_DIR)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Invalid file path."));
            }
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);

            return ResponseEntity.ok(Map.of(
                    "message", "Image uploaded successfully",
                    "imageUrl", "/uploads/" + filename));
        } catch (IOException e) {
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", "Failed to save uploaded image."));
        }
    }
}
