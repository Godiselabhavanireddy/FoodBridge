
package com.foodbridge;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class PasswordHashGenerator {

    public static void main(String[] args) {

        BCryptPasswordEncoder encoder =
                new BCryptPasswordEncoder();

        String newPassword = "FoodBridge@2026";

        String hashedPassword = encoder.encode(newPassword);

        System.out.println("New Password Hash:");
        System.out.println(hashedPassword);
    }
}

