package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.AuthDtos.*;
import com.etstoeic.security.UserPrincipal;
import com.etstoeic.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ApiResponse<AuthResponse> register(@Valid @RequestBody RegisterRequest req) {
        return ApiResponse.ok("Đăng ký thành công", authService.register(req));
    }

    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest req) {
        return ApiResponse.ok("Đăng nhập thành công", authService.login(req));
    }

    @PostMapping("/refresh")
    public ApiResponse<AuthResponse> refresh(@Valid @RequestBody RefreshRequest req) {
        return ApiResponse.ok(authService.refresh(req));
    }

    @GetMapping("/me")
    public ApiResponse<UserDto> me(@AuthenticationPrincipal UserPrincipal user) {
        return ApiResponse.ok(authService.getProfile(user.id()));
    }

    @PutMapping("/me")
    public ApiResponse<UserDto> updateProfile(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody ProfileUpdateRequest req
    ) {
        return ApiResponse.ok("Đã cập nhật hồ sơ", authService.updateProfile(user.id(), req));
    }
}
