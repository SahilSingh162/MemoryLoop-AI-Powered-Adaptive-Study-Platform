package com.memoryloop.controller;

import com.memoryloop.security.JwtUtil;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.DuplicateKeyException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Locale;

@RestController
public class AuthController {

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public AuthController(
        JdbcTemplate jdbcTemplate,
        PasswordEncoder passwordEncoder,
        JwtUtil jwtUtil
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    public record SignupRequest(

        @NotBlank
        @Size(max = 100)
        String full_name,

        @NotBlank
        @Email
        @Size(max = 150)
        String email,

        @NotBlank
        @Size(min = 8, max = 72)
        String password

    ) {}

    public record LoginRequest(

        @NotBlank
        @Email
        @Size(max = 150)
        String email,

        @NotBlank
        @Size(max = 72)
        String password

    ) {}

    static boolean reservedEmail(String email) {
        String domain = email.substring(email.lastIndexOf("@") + 1).toLowerCase(Locale.ROOT);
        return domain.equals("example.com") || domain.equals("example.org")
            || domain.equals("example.net") || domain.equals("localhost")
            || domain.endsWith(".example") || domain.endsWith(".test")
            || domain.endsWith(".invalid") || domain.endsWith(".localhost");
    }

    @PostMapping("/signup")
    public ResponseEntity<?> signup(
        @Valid @RequestBody SignupRequest request
    ) {

        if (request.password().getBytes(
            StandardCharsets.UTF_8
        ).length > 72) {

            return ResponseEntity.badRequest().body(
                Map.of("detail", "Password is too long")
            );
        }

        String email = request.email()
            .trim()
            .toLowerCase(Locale.ROOT);

        if (reservedEmail(email)) {
            return ResponseEntity.badRequest().body(Map.of("detail", "Please enter a valid email address"));
        }

        String hashedPassword =
            passwordEncoder.encode(request.password());

        try {

            Long userId = jdbcTemplate.queryForObject(
                """
                INSERT INTO users
                (full_name, email, password_hash)
                VALUES (?, ?, ?)
                RETURNING id
                """,
                Long.class,
                request.full_name().trim(),
                email,
                hashedPassword
            );

            return ResponseEntity.status(201).body(
                Map.of(
                    "message", "Account created successfully",
                    "user_id", userId
                )
            );

        } catch (DuplicateKeyException e) {

            return ResponseEntity.status(409).body(
                Map.of("detail", "Email already registered")
            );
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(
        @Valid @RequestBody LoginRequest request
    ) {

        String email = request.email()
            .trim()
            .toLowerCase(Locale.ROOT);

        if (reservedEmail(email)) {
            return ResponseEntity.badRequest().body(Map.of("detail", "Please enter a valid email address"));
        }

        List<Map<String, Object>> users =
            jdbcTemplate.queryForList(
                """
                SELECT id, full_name, email, password_hash
                FROM users
                WHERE email = ?
                """,
                email
            );

        if (users.isEmpty() || request.password().getBytes(
            StandardCharsets.UTF_8
        ).length > 72) {

            return ResponseEntity.status(401).body(
                Map.of("detail", "Invalid email or password")
            );
        }

        Map<String, Object> user = users.get(0);

        String hashedPassword =
            (String) user.get("password_hash");

        if (!passwordEncoder.matches(
            request.password(),
            hashedPassword
        )) {

            return ResponseEntity.status(401).body(
                Map.of("detail", "Invalid email or password")
            );
        }

        Long userId = ((Number) user.get("id")).longValue();

        String token = jwtUtil.generateToken(userId);

        return ResponseEntity.ok(
            Map.of(
                "access_token", token,
                "token_type", "bearer",
                "user_id", userId,
                "full_name", user.get("full_name")
            )
        );
    }

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        List<Map<String, Object>> users =
            jdbcTemplate.queryForList(
                """
                SELECT id, full_name, email,
                       daily_study_minutes
                FROM users
                WHERE id = ?
                """,
                userId
            );

        if (users.isEmpty()) {

            return ResponseEntity.status(401).body(
                Map.of("detail", "User not found")
            );
        }

        return ResponseEntity.ok(users.get(0));
    }
}