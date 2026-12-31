package com.etstoeic.infrastructure.storage;

import com.etstoeic.common.AppException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class MediaStorageService {
    private static final Logger log = LoggerFactory.getLogger(MediaStorageService.class);
    private static final DateTimeFormatter AMZ_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");
    private static final DateTimeFormatter DATE_STAMP_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final Path mediaRoot;
    private final String r2Endpoint;
    private final String r2AccessKeyId;
    private final String r2SecretAccessKey;
    private final String r2BucketName;
    private final String r2PublicUrl;
    private final HttpClient httpClient;

    public MediaStorageService(
            @Value("${app.media.storage-path:../data/media}") String storagePath,
            @Value("${app.media.r2.endpoint:}") String r2Endpoint,
            @Value("${app.media.r2.access-key-id:}") String r2AccessKeyId,
            @Value("${app.media.r2.secret-access-key:}") String r2SecretAccessKey,
            @Value("${app.media.r2.bucket-name:}") String r2BucketName,
            @Value("${app.media.r2.public-url:}") String r2PublicUrl
    ) {
        this.mediaRoot = Path.of(storagePath).toAbsolutePath().normalize();
        this.r2Endpoint = trimTrailingSlash(r2Endpoint);
        this.r2AccessKeyId = r2AccessKeyId != null ? r2AccessKeyId.trim() : "";
        this.r2SecretAccessKey = r2SecretAccessKey != null ? r2SecretAccessKey.trim() : "";
        this.r2BucketName = r2BucketName != null ? r2BucketName.trim() : "";
        this.r2PublicUrl = trimTrailingSlash(r2PublicUrl);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    public boolean isR2PublicEnabled() {
        return !r2PublicUrl.isEmpty();
    }

    public boolean isR2UploadEnabled() {
        return !r2Endpoint.isEmpty()
                && !r2AccessKeyId.isEmpty()
                && !r2SecretAccessKey.isEmpty()
                && !r2BucketName.isEmpty();
    }

    public String getR2PublicUrl() {
        return r2PublicUrl;
    }

    /**
     * Resolves stored relative audio paths (/media/audio/...) to the Cloudflare R2 CDN URL
     * when R2_PUBLIC_URL is configured. Keeps WebP images and absolute URLs untouched.
     */
    public String resolveAudioUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return null;
        }
        String u = rawUrl.trim();
        if (u.startsWith("http://") || u.startsWith("https://")) {
            return u;
        }
        if (isR2PublicEnabled()) {
            if (u.startsWith("/media/audio/")) {
                return r2PublicUrl + "/" + u.substring("/media/".length());
            }
            if (u.startsWith("audio/")) {
                return r2PublicUrl + "/" + u;
            }
        }
        return u;
    }

    public Map<String, String> resolveAudioMap(Map<String, String> map) {
        if (map == null || map.isEmpty()) {
            return Map.of();
        }
        Map<String, String> resolved = new LinkedHashMap<>();
        map.forEach((k, v) -> {
            String url = resolveAudioUrl(v);
            if (url != null) {
                resolved.put(k, url);
            }
        });
        return resolved;
    }

    public String storeAudio(Integer year, Integer testNumber, Integer partNumber, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw AppException.badRequest("Vui lòng chọn tệp âm thanh MP3/M4A/OGG");
        }
        String original = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "audio.mp3";
        String ext = ".mp3";
        String contentType = "audio/mpeg";
        if (original.endsWith(".m4a")) {
            ext = ".m4a";
            contentType = "audio/mp4";
        } else if (original.endsWith(".ogg")) {
            ext = ".ogg";
            contentType = "audio/ogg";
        } else if (original.endsWith(".wav")) {
            ext = ".wav";
            contentType = "audio/wav";
        } else if (!original.endsWith(".mp3")) {
            throw AppException.badRequest("Chỉ hỗ trợ định dạng âm thanh .mp3, .m4a, .ogg, .wav");
        }

        String filename = (partNumber != null && partNumber >= 1 && partNumber <= 4)
                ? String.format("test_%02d_part%d%s", testNumber, partNumber, ext)
                : String.format("test_%02d_full%s", testNumber, ext);

        String objectKey = "audio/" + year + "/" + filename;

        if (isR2UploadEnabled()) {
            try {
                uploadMultipartToR2(objectKey, file, contentType);
                log.info("Uploaded audio directly to Cloudflare R2 (streamed): {}", objectKey);
                return "/media/" + objectKey;
            } catch (Exception e) {
                throw new RuntimeException("Không thể tải tệp âm thanh lên Cloudflare R2: " + e.getMessage(), e);
            }
        }

        Path targetDir = mediaRoot.resolve("audio").resolve(String.valueOf(year)).normalize();
        if (!targetDir.startsWith(mediaRoot)) {
            throw AppException.badRequest("Đường dẫn lưu trữ không hợp lệ");
        }
        try {
            Files.createDirectories(targetDir);
            Path target = targetDir.resolve(filename);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return "/media/" + objectKey;
        } catch (IOException e) {
            throw new RuntimeException("Không thể lưu tệp âm thanh", e);
        }
    }

    public String storeAvatar(Long userId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw AppException.badRequest("Vui lòng chọn ảnh đại diện");
        }
        if (file.getSize() > 5L * 1024 * 1024) {
            throw AppException.badRequest("Ảnh đại diện tối đa 5 MB");
        }

        String ct = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
        String original = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        String ext;
        String contentType;
        if (ct.contains("png") || original.endsWith(".png")) {
            ext = ".png";
            contentType = "image/png";
        } else if (ct.contains("webp") || original.endsWith(".webp")) {
            ext = ".webp";
            contentType = "image/webp";
        } else if (ct.contains("gif") || original.endsWith(".gif")) {
            ext = ".gif";
            contentType = "image/gif";
        } else if (ct.contains("jpeg") || ct.contains("jpg") || original.endsWith(".jpg") || original.endsWith(".jpeg")) {
            ext = ".jpg";
            contentType = "image/jpeg";
        } else {
            throw AppException.badRequest("Chỉ hỗ trợ ảnh định dạng JPG, PNG, WebP hoặc GIF");
        }

        String filename = "user_" + userId + "_" + System.currentTimeMillis() + ext;
        String objectKey = "avatars/" + filename;

        if (isR2UploadEnabled() && isR2PublicEnabled()) {
            try {
                uploadMultipartToR2(objectKey, file, contentType);
                log.info("Uploaded user avatar to Cloudflare R2 (streamed): {}", objectKey);
                return r2PublicUrl + "/" + objectKey;
            } catch (Exception e) {
                log.warn("R2 avatar upload failed, falling back to local disk: {}", e.getMessage());
            }
        }

        Path targetDir = mediaRoot.resolve("avatars").normalize();
        if (!targetDir.startsWith(mediaRoot)) {
            throw AppException.badRequest("Đường dẫn lưu trữ không hợp lệ");
        }
        try {
            Files.createDirectories(targetDir);
            Path target = targetDir.resolve(filename);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return "/media/" + objectKey;
        } catch (IOException e) {
            throw new RuntimeException("Không thể lưu ảnh đại diện", e);
        }
    }

    /**
     * Deletes a previously uploaded media asset (currently avatars or audio) from Cloudflare R2 or local disk.
     * Swallows cleanup errors with a warning log so profile/admin writes are never disrupted.
     */
    public void deleteMedia(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return;
        }
        String u = rawUrl.trim();
        try {
            if (isR2PublicEnabled() && u.startsWith(r2PublicUrl + "/")) {
                String objectKey = u.substring(r2PublicUrl.length() + 1);
                if (isManagedDeleteKey(objectKey) && isR2UploadEnabled()) {
                    deleteFromR2(objectKey);
                    log.info("Deleted old media from Cloudflare R2: {}", objectKey);
                }
                return;
            }
            if (u.startsWith("/media/")) {
                String rel = u.substring("/media/".length());
                if (!isManagedDeleteKey(rel)) {
                    return;
                }
                Path target = mediaRoot.resolve(rel).normalize();
                if (target.startsWith(mediaRoot)) {
                    Files.deleteIfExists(target);
                }
                if (isR2UploadEnabled() && rel.startsWith("audio/")) {
                    deleteFromR2(rel);
                }
            }
        } catch (Exception e) {
            log.warn("Failed to delete old media asset {}: {}", rawUrl, e.getMessage());
        }
    }

    private static boolean isManagedDeleteKey(String key) {
        if (key == null || key.isBlank() || key.contains("..")) {
            return false;
        }
        return key.startsWith("avatars/") || key.startsWith("audio/");
    }

    private void uploadMultipartToR2(String objectKey, MultipartFile file, String contentType) throws Exception {
        Path tempFile = Files.createTempFile("ets-r2-upload-", ".tmp");
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream rawIn = file.getInputStream();
                 DigestInputStream digestIn = new DigestInputStream(rawIn, md);
                 OutputStream out = Files.newOutputStream(tempFile)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = digestIn.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
            }
            String payloadHash = HexFormat.of().formatHex(md.digest());
            uploadFileToR2(objectKey, tempFile, payloadHash, contentType);
        } finally {
            try {
                Files.deleteIfExists(tempFile);
            } catch (IOException ignored) {}
        }
    }

    private void uploadFileToR2(String objectKey, Path tempFile, String payloadHash, String contentType) throws Exception {
        URI endpointUri = URI.create(r2Endpoint);
        String host = endpointUri.getHost();
        if (endpointUri.getPort() > 0) {
            host += ":" + endpointUri.getPort();
        }
        String canonicalUri = "/" + r2BucketName + "/" + encodePath(objectKey);
        URI targetUri = URI.create(r2Endpoint + canonicalUri);

        ZonedDateTime now = ZonedDateTime.now(ZoneOffset.UTC);
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);
        String region = "auto";
        String service = "s3";

        String canonicalHeaders =
                "cache-control:public, max-age=31536000, immutable\n" +
                "content-type:" + contentType + "\n" +
                "host:" + host + "\n" +
                "x-amz-content-sha256:" + payloadHash + "\n" +
                "x-amz-date:" + amzDate + "\n";
        String signedHeaders = "cache-control;content-type;host;x-amz-content-sha256;x-amz-date";

        String canonicalRequest = "PUT\n" + canonicalUri + "\n\n" + canonicalHeaders + "\n" + signedHeaders + "\n" + payloadHash;
        String credentialScope = dateStamp + "/" + region + "/" + service + "/aws4_request";
        String stringToSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + credentialScope + "\n" + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

        byte[] signingKey = getSignatureKey(r2SecretAccessKey, dateStamp, region, service);
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey, stringToSign));
        String authorization = "AWS4-HMAC-SHA256 Credential=" + r2AccessKeyId + "/" + credentialScope
                + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

        HttpRequest request = HttpRequest.newBuilder(targetUri)
                .timeout(Duration.ofSeconds(180))
                .PUT(HttpRequest.BodyPublishers.ofFile(tempFile))
                .header("Cache-Control", "public, max-age=31536000, immutable")
                .header("Content-Type", contentType)
                .header("x-amz-content-sha256", payloadHash)
                .header("x-amz-date", amzDate)
                .header("Authorization", authorization)
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IOException("R2 PUT HTTP " + response.statusCode() + ": " + response.body());
        }
    }

    private void deleteFromR2(String objectKey) throws Exception {
        URI endpointUri = URI.create(r2Endpoint);
        String host = endpointUri.getHost();
        if (endpointUri.getPort() > 0) {
            host += ":" + endpointUri.getPort();
        }
        String canonicalUri = "/" + r2BucketName + "/" + encodePath(objectKey);
        URI targetUri = URI.create(r2Endpoint + canonicalUri);

        ZonedDateTime now = ZonedDateTime.now(ZoneOffset.UTC);
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);
        String region = "auto";
        String service = "s3";

        String payloadHash = sha256Hex(new byte[0]);
        String canonicalHeaders =
                "host:" + host + "\n" +
                "x-amz-content-sha256:" + payloadHash + "\n" +
                "x-amz-date:" + amzDate + "\n";
        String signedHeaders = "host;x-amz-content-sha256;x-amz-date";

        String canonicalRequest = "DELETE\n" + canonicalUri + "\n\n" + canonicalHeaders + "\n" + signedHeaders + "\n" + payloadHash;
        String credentialScope = dateStamp + "/" + region + "/" + service + "/aws4_request";
        String stringToSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + credentialScope + "\n" + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

        byte[] signingKey = getSignatureKey(r2SecretAccessKey, dateStamp, region, service);
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey, stringToSign));
        String authorization = "AWS4-HMAC-SHA256 Credential=" + r2AccessKeyId + "/" + credentialScope
                + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

        HttpRequest request = HttpRequest.newBuilder(targetUri)
                .timeout(Duration.ofSeconds(30))
                .DELETE()
                .header("x-amz-content-sha256", payloadHash)
                .header("x-amz-date", amzDate)
                .header("Authorization", authorization)
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 300 && response.statusCode() != 404) {
            throw new IOException("R2 DELETE HTTP " + response.statusCode() + ": " + response.body());
        }
    }

    private static String encodePath(String key) {
        String[] parts = key.split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) sb.append('/');
            sb.append(URLEncoder.encode(parts[i], StandardCharsets.UTF_8).replace("+", "%20"));
        }
        return sb.toString();
    }

    private static String sha256Hex(byte[] data) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return HexFormat.of().formatHex(md.digest(data));
    }

    private static byte[] hmacSha256(byte[] key, String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] getSignatureKey(String secretKey, String dateStamp, String region, String service) throws Exception {
        byte[] kDate = hmacSha256(("AWS4" + secretKey).getBytes(StandardCharsets.UTF_8), dateStamp);
        byte[] kRegion = hmacSha256(kDate, region);
        byte[] kService = hmacSha256(kRegion, service);
        return hmacSha256(kService, "aws4_request");
    }

    private static String trimTrailingSlash(String s) {
        if (s == null) return "";
        String t = s.trim();
        while (t.endsWith("/")) {
            t = t.substring(0, t.length() - 1);
        }
        return t;
    }
}
