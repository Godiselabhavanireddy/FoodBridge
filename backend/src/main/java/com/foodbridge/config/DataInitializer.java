package com.foodbridge.config;

import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class DataInitializer {

    @Bean
    public CommandLineRunner seedDefaultAdmin(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        return args -> {
            try {
                if (!userRepository.existsByRole(UserRole.ADMIN)) {
                    User admin = new User();
                    admin.setFullName("FoodBridge System Admin");
                    admin.setEmail("admin@foodbridge.org");
                    admin.setPassword(passwordEncoder.encode("Admin@1234"));
                    admin.setPhone("9000000000");
                    admin.setRole(UserRole.ADMIN);
                    admin.setVerified(true);
                    admin.setEnabled(true);
                    admin.setCity("Bengaluru");
                    admin.setLocality("Central Command");
                    userRepository.save(admin);
                }
            } catch (Exception ignored) {
                // Avoid startup failure when running sliced tests without DB
            }
        };
    }
}
