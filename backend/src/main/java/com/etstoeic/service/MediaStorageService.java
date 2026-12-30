package com.etstoeic.service;

import com.etstoeic.common.AppException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

@Service
public class MediaStorageService {
    private final Path mediaRoot;

    public MediaStorageService(@Value("${app.media.storage-path:../data/media}") String storagePath) {
        this.mediaRoot = Path.of(storagePath).toAbsolutePath().normalize();
    }

    public String storeAudio(Integer year, Integer testNumber, Integer partNumber, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw AppException.badRequest("Vui lòng chọn tệp âm thanh MP3/M4A/OGG");
        }
        String original = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "audio.mp3";
        String ext = ".mp3";
        if (original.endsWith(".m4a")) ext = ".m4a";
        else if (original.endsWith(".ogg")) ext = ".ogg";
        else if (original.endsWith(".wav")) ext = ".wav";
        else if (!original.endsWith(".mp3")) {
            throw AppException.badRequest("Chỉ hỗ trợ định dạng âm thanh .mp3, .m4a, .ogg, .wav");
        }

        String filename = (partNumber != null && partNumber >= 1 && partNumber <= 4)
                ? String.format("test_%02d_part%d%s", testNumber, partNumber, ext)
                : String.format("test_%02d_full%s", testNumber, ext);

        Path targetDir = mediaRoot.resolve("audio").resolve(String.valueOf(year)).normalize();
        if (!targetDir.startsWith(mediaRoot)) {
            throw AppException.badRequest("Đường dẫn lưu trữ không hợp lệ");
        }
        try {
            Files.createDirectories(targetDir);
            Path target = targetDir.resolve(filename);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return "/media/audio/" + year + "/" + filename;
        } catch (IOException e) {
            throw new RuntimeException("Không thể lưu tệp âm thanh", e);
        }
    }
}
