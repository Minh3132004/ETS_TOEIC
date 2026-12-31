package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.AuthDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ApiResponse<AuthResponse> register(
            @Valid @RequestBody RegisterRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken
    ) {
        return ApiResponse.ok("Đăng ký thành công", authService.register(req, guestToken));
    }

    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(
            @Valid @RequestBody LoginRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken
    ) {
        return ApiResponse.ok("Đăng nhập thành công", authService.login(req, guestToken));
    }

    @PostMapping("/refresh")
    public ApiResponse<AuthResponse> refresh(
            @Valid @RequestBody RefreshRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken
    ) {
        return ApiResponse.ok(authService.refresh(req, guestToken));
    }

    @PostMapping("/forgot-password")
    public ApiResponse<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest req) {
        authService.requestPasswordReset(req);
        return ApiResponse.ok("Nếu email tồn tại trong hệ thống, mã xác nhận 6 số đã được gửi tới hộp thư của bạn.", null);
    }

    @PostMapping("/reset-password")
    public ApiResponse<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        authService.resetPassword(req);
        return ApiResponse.ok("Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.", null);
    }

    @GetMapping("/me")
    public ApiResponse<UserDto> me(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken
    ) {
        return ApiResponse.ok(authService.getProfile(user.id(), guestToken));
    }

    @PutMapping("/me")
    public ApiResponse<UserDto> updateProfile(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody ProfileUpdateRequest req
    ) {
        return ApiResponse.ok("Đã cập nhật hồ sơ", authService.updateProfile(user.id(), req));
    }

    @PostMapping("/me/avatar")
    public ApiResponse<UserDto> uploadAvatar(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam("file") MultipartFile file
    ) {
        return ApiResponse.ok("Đã cập nhật ảnh đại diện", authService.updateAvatar(user.id(), file));
    }

    @DeleteMapping("/me/avatar")
    public ApiResponse<UserDto> deleteAvatar(@AuthenticationPrincipal UserPrincipal user) {
        return ApiResponse.ok("Đã xóa ảnh đại diện", authService.removeAvatar(user.id()));
    }

    @PutMapping("/me/password")
    public ApiResponse<Void> changePassword(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody ChangePasswordRequest req
    ) {
        authService.changePassword(user.id(), req);
        return ApiResponse.ok("Đổi mật khẩu thành công", null);
    }
}
