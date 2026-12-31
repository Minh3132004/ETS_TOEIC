package com.etstoeic.infrastructure.mail;

import com.etstoeic.common.AppException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Properties;

@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final String host;
    private final int port;
    private final String username;
    private final String password;
    private final String fromAddress;
    private final String fromName;
    private final JavaMailSenderImpl mailSender;

    public EmailService(
            @Value("${app.mail.host:}") String host,
            @Value("${app.mail.port:587}") int port,
            @Value("${app.mail.username:}") String username,
            @Value("${app.mail.password:}") String password,
            @Value("${app.mail.from:}") String fromAddress,
            @Value("${app.mail.from-name:TOEIC}") String fromName
    ) {
        this.host = host != null ? host.trim() : "";
        this.port = port;
        this.username = username != null ? username.trim() : "";
        this.password = password != null ? password.trim() : "";
        this.fromAddress = (fromAddress != null && !fromAddress.isBlank()) ? fromAddress.trim() : this.username;
        this.fromName = (fromName != null && !fromName.isBlank()) ? fromName.trim() : "TOEIC";
        this.mailSender = buildMailSender();
    }

    private JavaMailSenderImpl buildMailSender() {
        if (!isConfigured()) {
            return null;
        }
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username);
        sender.setPassword(password);
        sender.setDefaultEncoding("UTF-8");

        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        if (port == 465) {
            props.put("mail.smtp.ssl.enable", "true");
        } else {
            props.put("mail.smtp.starttls.enable", "true");
        }
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
        return sender;
    }

    public boolean isConfigured() {
        return !host.isEmpty() && !username.isEmpty() && !password.isEmpty();
    }

    public void sendPasswordResetOtp(String toEmail, String fullName, String otpCode) {
        if (mailSender == null) {
            log.warn("Password reset requested for {} but SMTP is not configured (MAIL_HOST / MAIL_USERNAME / MAIL_PASSWORD).", toEmail);
            throw AppException.serviceUnavailable(
                    "Hệ thống chưa cấu hình máy chủ gửi email (SMTP). Vui lòng cấu hình MAIL_HOST, MAIL_USERNAME và MAIL_PASSWORD trong tệp .env của máy chủ."
            );
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(fromAddress, fromName);
            helper.setTo(toEmail);
            helper.setSubject("Mã xác nhận đặt lại mật khẩu TOEIC");

            String safeName = fullName != null && !fullName.isBlank() ? escapeHtml(fullName) : "bạn";
            String html = """
                <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#14161a;background:#ffffff;border:1px solid #e6e7eb;border-radius:16px">
                  <h2 style="margin:0 0 12px;font-size:20px;color:#14161a">Đặt lại mật khẩu</h2>
                  <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#525866">
                    Xin chào <strong>%s</strong>,<br/>
                    Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản TOEIC. Hãy nhập mã xác nhận bên dưới (có hiệu lực trong <strong>15 phút</strong>):
                  </p>
                  <div style="text-align:center;margin:20px 0;padding:16px;background:#eef4ff;border:1px solid #c7d7fe;border-radius:12px">
                    <span style="font-family:monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#1849a9">%s</span>
                  </div>
                  <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#6e7687">
                    Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu của bạn sẽ không bị thay đổi.
                  </p>
                </div>
                """.formatted(safeName, otpCode);

            helper.setText(html, true);
            mailSender.send(message);
            log.info("Sent password reset OTP email to {}", toEmail);
        } catch (AppException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Failed to send password reset email to {}", toEmail, ex);
            throw AppException.serviceUnavailable("Không thể gửi email xác nhận lúc này. Vui lòng thử lại sau.");
        }
    }

    private String escapeHtml(String input) {
        return input.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
