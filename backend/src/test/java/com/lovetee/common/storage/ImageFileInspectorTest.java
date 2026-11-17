package com.lovetee.common.storage;

import com.lovetee.common.exception.PayloadTooLargeException;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Images of the catalogue (avatars, product images): the content decides the format, never the file name. */
class ImageFileInspectorTest {

    private static final long FIVE_MB = 5L * 1024 * 1024;

    private static byte[] image(String format, int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), format, out);
        return out.toByteArray();
    }

    @Test
    void aPngWithAnAcceptedNameIsStored() throws Exception {
        ImageFileInspector.InspectedImage image = ImageFileInspector.inspectDesignImage("a.png", "image/png",
                image("png", 400, 400), FIVE_MB, 200);

        assertThat(image.format()).isEqualTo(ImageFileInspector.Format.PNG);
        assertThat(image.width()).isEqualTo(400);
    }

    @Test
    void aGifRenamedToPngIsRefusedByItsContent() throws IOException {
        byte[] gif = image("gif", 400, 400);
        assertThatThrownBy(() -> ImageFileInspector.inspectDesignImage("a.png", "image/png", gif, FIVE_MB, 200))
                .isInstanceOf(ImageFileInspector.InvalidImageException.class)
                .hasMessageContaining("không phải");
    }

    @Test
    void anImageOverTheLimitIsRefusedWith413() {
        byte[] sixMegabytes = new byte[6 * 1024 * 1024];
        assertThatThrownBy(() -> ImageFileInspector.inspectDesignImage("big.jpg", "image/jpeg", sixMegabytes, FIVE_MB, 200))
                .isInstanceOf(PayloadTooLargeException.class);
    }

    @Test
    void aTooSmallImageIsRefused() throws IOException {
        byte[] small = image("png", 150, 150);
        assertThatThrownBy(() -> ImageFileInspector.inspectDesignImage("a.png", "image/png", small, FIVE_MB, 200))
                .isInstanceOf(ImageFileInspector.InvalidImageException.class)
                .hasMessageContaining("quá nhỏ");
    }

    @Test
    void webpSizeIsReadFromItsHeader() throws Exception {
        byte[] webp = new byte[40];
        System.arraycopy("RIFF".getBytes(), 0, webp, 0, 4);
        System.arraycopy("WEBP".getBytes(), 0, webp, 8, 4);
        System.arraycopy("VP8X".getBytes(), 0, webp, 12, 4);
        int width = 640 - 1;
        int height = 480 - 1;
        webp[24] = (byte) width;
        webp[25] = (byte) (width >> 8);
        webp[27] = (byte) height;
        webp[28] = (byte) (height >> 8);

        ImageFileInspector.InspectedImage image = ImageFileInspector.inspectDesignImage("a.webp", "image/webp", webp, FIVE_MB, 300);

        assertThat(image.width()).isEqualTo(640);
        assertThat(image.height()).isEqualTo(480);
    }
}
