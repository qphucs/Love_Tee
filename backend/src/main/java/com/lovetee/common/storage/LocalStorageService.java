package com.lovetee.common.storage;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.UUID;

/** Stores files on the local disk under lovetee.custom.upload-dir; they are served at /uploads/**. */
@Slf4j
@Service
public class LocalStorageService implements StorageService {

    public static final String PUBLIC_PREFIX = "/uploads/";

    private final Path rootDirectory;

    public LocalStorageService(@Value("${lovetee.custom.upload-dir:uploads}") String uploadDir) {
        this.rootDirectory = Paths.get(uploadDir).toAbsolutePath().normalize();
        try {
            // Created up front so the /uploads/** resource mapping points to an existing folder.
            Files.createDirectories(rootDirectory);
        } catch (IOException e) {
            throw new UncheckedIOException("Không tạo được thư mục lưu file: " + rootDirectory, e);
        }
    }

    /** file: URL of the upload folder, always ending with "/" as Spring resource locations require. */
    public String getRootLocation() {
        String uri = rootDirectory.toUri().toString();
        return uri.endsWith("/") ? uri : uri + "/";
    }

    public Path getRootDirectory() {
        return rootDirectory;
    }

    @Override
    public String store(byte[] content, String folder, String extension) {
        LocalDate today = LocalDate.now();
        // The file name is always generated: user-provided names never reach the disk.
        String storageKey = String.format("%s/%d/%02d/%s.%s",
                folder, today.getYear(), today.getMonthValue(), UUID.randomUUID(), extension);
        Path target = resolveInsideRoot(storageKey);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content);
        } catch (IOException e) {
            throw new UncheckedIOException("Không lưu được file tải lên", e);
        }
        return publicUrl(storageKey);
    }

    @Override
    public void delete(String publicUrl) {
        if (publicUrl == null || !publicUrl.startsWith(PUBLIC_PREFIX)) {
            return;
        }
        String storageKey = publicUrl.substring(PUBLIC_PREFIX.length());
        try {
            Files.deleteIfExists(resolveInsideRoot(storageKey));
        } catch (IOException | IllegalArgumentException e) {
            // A leftover file is harmless; never fail the business operation because of it.
            log.warn("Could not delete stored file {}: {}", publicUrl, e.getMessage());
        }
    }

    @Override
    public String publicUrl(String storageKey) {
        return PUBLIC_PREFIX + storageKey;
    }

    /** Resolves a key and refuses anything that would escape the upload directory ("../"). */
    private Path resolveInsideRoot(String storageKey) {
        Path target = rootDirectory.resolve(storageKey).normalize();
        if (!target.startsWith(rootDirectory)) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return target;
    }
}
