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

    public record UserDto(
            Long id,
            String email,
            String fullName,
            String role,
            Integer targetScore,
            boolean enabled,
            Instant createdAt
    ) {}

    public record AuthResponse(
            String accessToken,
            String refreshToken,
            UserDto user
    ) {}
}
