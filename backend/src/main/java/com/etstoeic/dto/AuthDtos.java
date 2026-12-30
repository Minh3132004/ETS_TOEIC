package com.etstoeic.dto;

import jakarta.validation.constraints.*;
import java.time.Instant;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Email không được để trống")
            @Email(message = "Email không đúng định dạng")
            String email,

            @NotBlank(message = "Mật khẩu không được để trống")
            @Size(min = 6, max = 100, message = "Mật khẩu phải từ 6 ký tự trở lên")
            String password,

            @NotBlank(message = "Họ tên không được để trống")
            @Size(min = 2, max = 120, message = "Họ tên từ 2 đến 120 ký tự")
            String fullName,

            @Min(10) @Max(990)
            Integer targetScore
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Email không được để trống")
            @Email(message = "Email không đúng định dạng")
            String email,

            @NotBlank(message = "Mật khẩu không được để trống")
            String password
    ) {}

    public record RefreshRequest(
            @NotBlank(message = "Refresh token không được để trống")
            String refreshToken
    ) {}

    public record ProfileUpdateRequest(
            @NotBlank(message = "Họ tên không được để trống")
            @Size(min = 2, max = 120)
            String fullName,

            @NotNull @Min(10) @Max(990)
            Integer targetScore
    ) {}

    public record ChangePasswordRequest(
            @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
            String currentPassword,

            @NotBlank(message = "Vui lòng nhập mật khẩu mới")
            @Size(min = 6, max = 100, message = "Mật khẩu mới phải từ 6 ký tự trở lên")
            String newPassword
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank(message = "Email không được để trống")
            @Email(message = "Email không đúng định dạng")
            String email
    ) {}

    public record ResetPasswordRequest(
            @NotBlank(message = "Email không được để trống")
            @Email(message = "Email không đúng định dạng")
            String email,

            @NotBlank(message = "Vui lòng nhập mã xác nhận")
            @Pattern(regexp = "^\\d{6}$", message = "Mã xác nhận gồm đúng 6 chữ số")
            String code,

            @NotBlank(message = "Vui lòng nhập mật khẩu mới")
            @Size(min = 6, max = 100, message = "Mật khẩu mới phải từ 6 ký tự trở lên")
            String newPassword
    ) {}

    public record UserDto(
            Long id,
            String email,
            String fullName,
            String role,
            Integer targetScore,
            String avatarUrl,
            boolean enabled,
            Instant createdAt
    ) {}

    public record AuthResponse(
            String accessToken,
            String refreshToken,
            UserDto user
    ) {}
}
