package com.etstoeic.service;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.AuthDtos.*;
import com.etstoeic.entity.User;
import com.etstoeic.repository.UserRepository;
import com.etstoeic.security.JwtService;
import io.jsonwebtoken.Claims;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw AppException.conflict("Email này đã được đăng ký");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setFullName(req.fullName().trim());
        user.setRole("USER");
        user.setTargetScore(req.targetScore() != null ? req.targetScore() : 750);
        user.setEnabled(true);
        user = userRepository.save(user);
        return issueTokens(user);
    }

    public AuthResponse login(LoginRequest req) {
        User user = userRepository.findByEmailIgnoreCase(req.email().trim())
                .orElseThrow(() -> AppException.unauthorized("Email hoặc mật khẩu không đúng"));
        if (!user.isEnabled()) {
            throw AppException.forbidden("Tài khoản đã bị vô hiệu hóa");
        }
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw AppException.unauthorized("Email hoặc mật khẩu không đúng");
        }
        return issueTokens(user);
    }

    public AuthResponse refresh(RefreshRequest req) {
        try {
            Claims claims = jwtService.parseToken(req.refreshToken());
            if (!"refresh".equals(claims.get("type", String.class))) {
                throw AppException.unauthorized("Refresh token không hợp lệ");
            }
            Long userId = Long.parseLong(claims.getSubject());
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> AppException.unauthorized("Tài khoản không tồn tại"));
            if (!user.isEnabled()) {
                throw AppException.forbidden("Tài khoản đã bị vô hiệu hóa");
            }
            return issueTokens(user);
        } catch (AppException ex) {
            throw ex;
        } catch (Exception ex) {
            throw AppException.unauthorized("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
        }
    }

    public UserDto getProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        return toDto(user);
    }

    @Transactional
    public UserDto updateProfile(Long userId, ProfileUpdateRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        user.setFullName(req.fullName().trim());
        user.setTargetScore(req.targetScore());
        return toDto(userRepository.save(user));
    }

    private AuthResponse issueTokens(User user) {
        return new AuthResponse(
                jwtService.generateAccessToken(user),
                jwtService.generateRefreshToken(user),
                toDto(user)
        );
    }

    public static UserDto toDto(User u) {
        return new UserDto(
                u.getId(), u.getEmail(), u.getFullName(),
                u.getRole(), u.getTargetScore(), u.isEnabled(), u.getCreatedAt()
        );
    }
}
