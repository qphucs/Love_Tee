package com.lovetee.review;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.storage.ImageFileInspector;
import com.lovetee.common.storage.ImageFileInspector.InspectedImage;
import com.lovetee.common.storage.StorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

/**
 * Images of a review: checked without trusting the client (real format from the first bytes, JPG / PNG / WEBP,
 * at most 5MB), large JPG / PNG scaled down to 1600 px on the long side, stored under /uploads/reviews/ (public, as
 * they are shown on the product page). A file stored by a transaction that rolls back is deleted again.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ReviewImageStorage {

    public static final long MAX_BYTES = 5L * 1024 * 1024;
    static final int MIN_PIXELS = 100;
    static final int MAX_SIDE = 1600;
    static final String FOLDER = "reviews";

    private final StorageService storageService;

    /** Checks and stores one image; position (1-based) is used in the error messages. Returns its public URL. */
    public String store(MultipartFile file, int position) {
        InspectedImage image;
        try {
            image = ImageFileInspector.inspectDesignImage(file.getOriginalFilename(), file.getContentType(),
                    file.getBytes(), MAX_BYTES, MIN_PIXELS);
        } catch (ImageFileInspector.InvalidImageException e) {
            throw new BadRequestException("Ảnh " + position + ": " + e.getMessage());
        } catch (IOException e) {
            throw new BadRequestException("Không đọc được ảnh " + position);
        }
        byte[] content = shrink(image);
        String url = storageService.store(content, FOLDER, image.format().getExtension());
        deleteOnRollback(url);
        return url;
    }

    /** JPG / PNG larger than MAX_SIDE are scaled down (WEBP is kept as sent: the JDK cannot write it). */
    static byte[] shrink(InspectedImage image) {
        if (image.format() == ImageFileInspector.Format.WEBP || Math.max(image.width(), image.height()) <= MAX_SIDE) {
            return image.content();
        }
        try {
            BufferedImage source = ImageIO.read(new ByteArrayInputStream(image.content()));
            if (source == null) {
                return image.content();
            }
            double scale = (double) MAX_SIDE / Math.max(source.getWidth(), source.getHeight());
            int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
            int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
            boolean png = image.format() == ImageFileInspector.Format.PNG;
            BufferedImage target = new BufferedImage(width, height, png ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
            Graphics2D graphics = target.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, 0, 0, width, height, null);
            graphics.dispose();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(target, png ? "png" : "jpg", out)) {
                return image.content();
            }
            byte[] smaller = out.toByteArray();
            return smaller.length < image.content().length ? smaller : image.content();
        } catch (IOException | RuntimeException e) {
            log.warn("Could not scale a review image down: {}", e.getMessage());
            return image.content();
        }
    }

    private void deleteOnRollback(String url) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    storageService.delete(url);
                }
            }
        });
    }
}
