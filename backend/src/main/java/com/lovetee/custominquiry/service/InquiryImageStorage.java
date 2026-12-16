package com.lovetee.custominquiry.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.PayloadTooLargeException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.custominquiry.config.CustomInquiryProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

/**
 * Reference images of custom inquiries, kept on the local disk in a folder that is NOT served publicly
 * (lovetee.custom-inquiry.private-upload-dir). The format is detected from the first bytes; the file name is generated.
 * There is no pixel-size rule: phones send large photos, only the file size is limited.
 */
@Slf4j
@Component
public class InquiryImageStorage {

    static final String FOLDER = "custom-inquiries";

    /** Format detected from the content: extension and content type served back. */
    public enum Format {
        JPEG("jpg", "image/jpeg"), PNG("png", "image/png"), WEBP("webp", "image/webp"), HEIC("heic", "image/heic");

        private final String extension;
        private final String contentType;

        Format(String extension, String contentType) {
            this.extension = extension;
            this.contentType = contentType;
        }

        public String getExtension() {
            return extension;
        }

        public String getContentType() {
            return contentType;
        }
    }

    /** A file written to the private folder. */
    public record StoredImage(String storageKey, String contentType, long size) {
    }

    private static final Set<String> HEIC_BRANDS = Set.of("heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1");

    private final Path rootDirectory;
    private final long maxBytes;

    public InquiryImageStorage(CustomInquiryProperties properties) {
        this.rootDirectory = Paths.get(properties.privateUploadDir()).toAbsolutePath().normalize();
        this.maxBytes = properties.maxImageBytes();
        try {
            Files.createDirectories(rootDirectory);
        } catch (IOException e) {
            throw new UncheckedIOException("Không tạo được thư mục lưu ảnh: " + rootDirectory, e);
        }
    }

    /**
     * Checks and writes one image. Inside a transaction the file is deleted again if the transaction rolls back.
     *
     * @param position 1-based position, used in the error messages ("Ảnh 3 ...")
     */
    public StoredImage store(MultipartFile file, int position) {
        return store(file, position, FOLDER);
    }

    /** Same checks, into another private folder (e.g. the photos of return requests). */
    public StoredImage store(MultipartFile file, int position, String folder) {
        if (file.getSize() > maxBytes) {
            throw new PayloadTooLargeException("Ảnh " + position + " vượt quá " + (maxBytes / (1024 * 1024)) + "MB");
        }
        Format format;
        try (InputStream input = file.getInputStream()) {
            format = detectFormat(input.readNBytes(16));
        } catch (IOException e) {
            throw new BadRequestException("Không đọc được ảnh " + position);
        }
        if (format == null) {
            throw new BadRequestException("Ảnh " + position + " không phải ảnh JPG, PNG, WEBP hoặc HEIC hợp lệ");
        }

        LocalDate today = LocalDate.now();
        String storageKey = String.format("%s/%d/%02d/%s.%s", folder, today.getYear(), today.getMonthValue(),
                UUID.randomUUID(), format.getExtension());
        Path target = resolve(storageKey);
        try {
            Files.createDirectories(target.getParent());
            try (InputStream input = file.getInputStream()) {
                Files.copy(input, target);
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Không lưu được ảnh tải lên", e);
        }
        deleteOnRollback(storageKey);
        return new StoredImage(storageKey, format.getContentType(), file.getSize());
    }

    /** The stored file, for the owner or the admin. */
    public Resource open(String storageKey) {
        Path path = resolve(storageKey);
        if (!Files.isRegularFile(path)) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh");
        }
        return new FileSystemResource(path);
    }

    public void delete(String storageKey) {
        try {
            Files.deleteIfExists(resolve(storageKey));
        } catch (IOException | IllegalArgumentException e) {
            log.warn("Could not delete inquiry image {}: {}", storageKey, e.getMessage());
        }
    }

    static Format detectFormat(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return Format.JPEG;
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return Format.PNG;
        }
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return Format.WEBP;
        }
        // HEIC / HEIF (iPhone photos): ISO box "ftyp" at offset 4, then the brand
        if (b.length >= 12 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p'
                && HEIC_BRANDS.contains(new String(b, 8, 4, StandardCharsets.US_ASCII))) {
            return Format.HEIC;
        }
        return null;
    }

    private void deleteOnRollback(String storageKey) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    delete(storageKey);
                }
            }
        });
    }

    /** Refuses anything that would escape the private folder ("../"). */
    private Path resolve(String storageKey) {
        Path target = rootDirectory.resolve(storageKey).normalize();
        if (!target.startsWith(rootDirectory)) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return target;
    }
}
