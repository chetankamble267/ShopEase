
package com.shopease.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

// This controller provides a basic API to check the backend.
@RestController
@RequestMapping("/api")
public class HealthController {

    // This method handles GET requests to /api/health.
    @GetMapping("/health")
    public Map<String, String> checkHealth() {

        // Spring Boot automatically converts this response into JSON.
        return Map.of(
            "application", "ShopEase",
            "status", "UP",
            "message", "ShopEase backend is running successfully!"
        );
    }
}
