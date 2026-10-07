package com.lovetee.custom.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.PayloadTooLargeException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.custom.config.CustomProperties;
import com.lovetee.custom.dto.request.CustomRequestPayload;
import com.lovetee.custom.entity.CustomType;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CustomRequestValidatorTest {

    private final CustomProperties properties = new CustomProperties(14, 5, 5, 2, 300, 30, 15,
            new BigDecimal("2000000"), new CustomProperties.Shipping(new BigDecimal("30000"), new BigDecimal("499000")), "uploads");
    private final CustomRequestValidator validator = new CustomRequestValidator(properties);

    private Product product;
    private Product otherProduct;
    private Map<Long, ProductVariant> variants;

    @BeforeEach
    void setUp() {
        product = Product.builder().productId(1L).productName("Áo thun").isActive(true).allowCustomization(true).build();
        otherProduct = Product.builder().productId(2L).productName("Hoodie").isActive(true).allowCustomization(true).build();
        variants = new HashMap<>();
        variants.put(10L, ProductVariant.builder().variantId(10L).product(product).size("M").color("Hồng").isActive(true).build());
        variants.put(11L, ProductVariant.builder().variantId(11L).product(product).size("L").color("Navy").isActive(true).build());
        variants.put(20L, ProductVariant.builder().variantId(20L).product(otherProduct).size("M").color("Đen").isActive(true).build());
        variants.put(12L, ProductVariant.builder().variantId(12L).product(product).size("XL").color("Trắng").isActive(false).build());
    }

    private static CustomRequestPayload.Item item(int order, long variantId, String type, String placement, String text, String font) {
        CustomRequestPayload.Item item = new CustomRequestPayload.Item();
        item.setDisplayOrder(order);
        item.setVariantId(variantId);
        item.setCustomType(type);
        item.setPlacement(placement);
        item.setTextContent(text);
        item.setFontStyle(font);
        return item;
    }

    private static CustomRequestPayload payload(CustomRequestPayload.Item... items) {
        CustomRequestPayload payload = new CustomRequestPayload();
        payload.setProductId(1L);
        payload.setItems(List.of(items));
        return payload;
    }

    private static byte[] image(String format, int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, format, out);
        return out.toByteArray();
    }

    private List<FieldErrorResponse> errorsOf(Runnable call) {
        try {
            call.run();
        } catch (BadRequestException e) {
            return e.getFieldErrors();
        }
        throw new AssertionError("expected a validation error");
    }

    @Test
    void validCoupleSetFromScenarioOne() throws IOException {
        CustomRequestPayload payload = payload(
                item(1, 10, "print", "front_center", "Hải 14.02.2023", "pacifico"),
                item(2, 11, "embroidery", "chest_left", "Trà", "dancing_script"));
        Map<Integer, CustomRequestValidator.UploadedFile> images = Map.of(1,
                new CustomRequestValidator.UploadedFile("anh.png", "image/png", image("png", 400, 400)));

        List<CustomRequestValidator.ValidatedItem> items = validator.validate(payload, product, variants, images, Map.of(), Map.of());

        assertThat(items).hasSize(2);
        assertThat(items.get(0).hasImage()).isTrue();
        assertThat(items.get(0).newImage().format()).isEqualTo(ImageFileInspector.Format.PNG);
        assertThat(items.get(1).customType()).isEqualTo(CustomType.EMBROIDERY);
        assertThat(items.get(1).hasImage()).isFalse();
    }

    @Test
    void embroideryWithImageIsRefused() throws IOException {
        CustomRequestPayload payload = payload(item(1, 10, "embroidery", "chest_left", "Trà", "pacifico"));
        Map<Integer, CustomRequestValidator.UploadedFile> images = Map.of(1,
                new CustomRequestValidator.UploadedFile("a.jpg", "image/jpeg", image("jpg", 400, 400)));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, images, Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).contains("items[0].image");
    }

    @Test
    void embroideryOnTheBackIsRefused() {
        CustomRequestPayload payload = payload(item(1, 10, "embroidery", "back_center", "Trà", "pacifico"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).contains("items[0].placement");
    }

    @Test
    void printedTextOf31CharactersIsRefused() {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", "a".repeat(31), "pacifico"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].textContent");
    }

    @Test
    void printedTextOf30CharactersIsAccepted() {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", "a".repeat(30), "pacifico"));
        assertThat(validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())).hasSize(1);
    }

    @Test
    void embroideredTextOver15CharactersIsRefused() {
        CustomRequestPayload payload = payload(item(1, 10, "embroidery", "chest_left", "a".repeat(16), "pacifico"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].textContent");
    }

    @Test
    void variantOfAnotherProductIsRefused() {
        CustomRequestPayload payload = payload(item(1, 20, "print", "front_center", "Love", "lobster"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].variantId");
    }

    @Test
    void inactiveVariantIsRefused() {
        CustomRequestPayload payload = payload(item(1, 12, "print", "front_center", "Love", "lobster"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].variantId");
    }

    @Test
    void gifUploadIsRefused() throws IOException {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", null, null));
        Map<Integer, CustomRequestValidator.UploadedFile> images = Map.of(1,
                new CustomRequestValidator.UploadedFile("a.gif", "image/gif", image("gif", 400, 400)));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, images, Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).contains("items[0].image");
    }

    @Test
    void gifRenamedToPngIsDetectedByItsContent() throws IOException {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", null, null));
        Map<Integer, CustomRequestValidator.UploadedFile> images = Map.of(1,
                new CustomRequestValidator.UploadedFile("a.png", "image/png", image("gif", 400, 400)));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, images, Map.of(), Map.of())))
                .extracting(FieldErrorResponse::message).anyMatch(message -> message.contains("không phải ảnh"));
    }

    @Test
    void imageOver5MbIs413() {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", null, null));
        byte[] sixMegabytes = new byte[6 * 1024 * 1024];
        Map<Integer, CustomRequestValidator.UploadedFile> images = Map.of(1,
                new CustomRequestValidator.UploadedFile("big.jpg", "image/jpeg", sixMegabytes));
        assertThatThrownBy(() -> validator.validate(payload, product, variants, images, Map.of(), Map.of()))
                .isInstanceOf(PayloadTooLargeException.class);
    }

    @Test
    void imageSmallerThan300PixelsIsRefused() throws IOException {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", null, null));
        Map<Integer, CustomRequestValidator.UploadedFile> images = Map.of(1,
                new CustomRequestValidator.UploadedFile("a.png", "image/png", image("png", 299, 500)));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, images, Map.of(), Map.of())))
                .extracting(FieldErrorResponse::message).anyMatch(message -> message.contains("quá nhỏ"));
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
        ImageFileInspector.InspectedImage image = ImageFileInspector.inspectDesignImage("a.webp", "image/webp", webp,
                5L * 1024 * 1024, 300);
        assertThat(image.width()).isEqualTo(640);
        assertThat(image.height()).isEqualTo(480);
    }

    @Test
    void itemNeedsTextOrImage() {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", "   ", null));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].textContent");
    }

    @Test
    void textNeedsAKnownFontAndPaletteColour() {
        CustomRequestPayload.Item noFont = item(1, 10, "print", "front_center", "Love", null);
        CustomRequestPayload.Item badColour = item(2, 11, "print", "front_center", "Love", "comic_sans");
        badColour.setTextColor("#123456");
        assertThat(errorsOf(() -> validator.validate(payload(noFont, badColour), product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field)
                .containsExactlyInAnyOrder("items[0].fontStyle", "items[1].fontStyle", "items[1].textColor");
    }

    @Test
    void keptImageCountsOnUpdateAndRemovingItLeavesNoContent() {
        CustomRequestPayload.Item keep = item(1, 10, "print", "front_center", null, null);
        assertThat(validator.validate(payload(keep), product, variants, Map.of(), Map.of(), Map.of(1, "/uploads/a.png")))
                .singleElement().satisfies(item -> assertThat(item.hasImage()).isTrue());

        CustomRequestPayload.Item remove = item(1, 10, "print", "front_center", null, null);
        remove.setRemoveImage(true);
        assertThat(errorsOf(() -> validator.validate(payload(remove), product, variants, Map.of(), Map.of(), Map.of(1, "/uploads/a.png"))))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].textContent");
    }

    @Test
    void productThatDoesNotAllowCustomisationIsRefused() {
        product.setAllowCustomization(false);
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", "Love", "lobster"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).contains("productId");
    }

    @Test
    void displayOrdersMustBeOneAndTwo() {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", "A", "lobster"),
                item(3, 11, "print", "front_center", "B", "lobster"));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), Map.of(), Map.of())))
                .extracting(FieldErrorResponse::field).contains("items");
    }

    @Test
    void previewMustBePng() throws IOException {
        CustomRequestPayload payload = payload(item(1, 10, "print", "front_center", "Love", "lobster"));
        Map<Integer, CustomRequestValidator.UploadedFile> previews = Map.of(1,
                new CustomRequestValidator.UploadedFile("p.jpg", "image/jpeg", image("jpg", 600, 700)));
        assertThat(errorsOf(() -> validator.validate(payload, product, variants, Map.of(), previews, Map.of())))
                .extracting(FieldErrorResponse::field).containsExactly("items[0].preview");
    }
}
