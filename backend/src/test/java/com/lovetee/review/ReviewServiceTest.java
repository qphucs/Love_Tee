package com.lovetee.review;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.review.ReviewDtos.MyReviewItem;
import com.lovetee.review.ReviewDtos.ReviewImage;
import com.lovetee.review.ReviewDtos.ReviewRequest;
import com.lovetee.review.ReviewDtos.ReviewSummary;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Đánh giá sản phẩm: who may review, images, the 30-day edit window and what the product page shows. */
class ReviewServiceTest {

    private static final int ME = 30;
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 18, 10, 0);

    private final ReviewQuery query = mock(ReviewQuery.class);
    private final ReviewImageStorage storage = mock(ReviewImageStorage.class);
    private final ReviewService service = new ReviewService(query, storage,
            Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));

    /** Product 5 of invoice 10: 2 bought, none returned, not reviewed yet. */
    private static ReviewQuery.ProductRow notReviewed(int returned) {
        return new ReviewQuery.ProductRow(5, "Áo thun LoveTee Heart", "M / Kem", 2, returned, null, null, null, null, null, null);
    }

    private static ReviewQuery.ProductRow reviewed(LocalDateTime createdAt) {
        return new ReviewQuery.ProductRow(5, "Áo thun LoveTee Heart", "M / Kem", 2, 0, 77, 4, "Ổn", false, createdAt, null);
    }

    @BeforeEach
    void setUp() {
        when(query.invoice(10)).thenReturn(Optional.of(new ReviewQuery.InvoiceOwner(ME, "completed")));
        when(query.invoice(11)).thenReturn(Optional.of(new ReviewQuery.InvoiceOwner(ME, "shipping")));
        when(query.invoice(12)).thenReturn(Optional.of(new ReviewQuery.InvoiceOwner(99, "completed")));
        when(query.productOf(anyInt(), eq(ME), eq(5))).thenReturn(Optional.of(notReviewed(0)));
        when(query.insert(anyInt(), anyInt(), anyInt(), anyInt(), any(), any())).thenReturn(77);
        when(query.images(any(), anyBoolean())).thenReturn(Map.of());
        when(storage.store(any(), anyInt())).thenAnswer(call -> "/uploads/reviews/2026/12/a" + call.getArgument(1) + ".jpg");
    }

    private static ReviewRequest stars(int rating, String comment) {
        ReviewRequest request = new ReviewRequest();
        request.setRating(rating);
        request.setComment(comment);
        return request;
    }

    private static List<MultipartFile> photos(int count) {
        List<MultipartFile> files = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            files.add(new MockMultipartFile("images", "anh" + i + ".jpg", "image/jpeg", new byte[]{1, 2, 3}));
        }
        return files;
    }

    @Test
    void aCustomerReviewsAProductOfTheirCompletedInvoice() {
        service.review(ME, 10, 5, stars(5, "  Đẹp  "), List.of());

        verify(query).insert(eq(ME), eq(10), eq(5), eq(5), eq("Đẹp"), eq(NOW));
        verify(query, never()).update(anyInt(), anyInt(), any(), any());
    }

    @Test
    void imagesAreStoredAndAttachedToTheReview() {
        service.review(ME, 10, 5, stars(5, null), photos(2));

        verify(storage, times(2)).store(any(), anyInt());
        verify(query).addImage(77, "/uploads/reviews/2026/12/a1.jpg", NOW);
        verify(query).addImage(77, "/uploads/reviews/2026/12/a2.jpg", NOW);
    }

    @Test
    void atMostFiveImagesPerReview() {
        assertThatThrownBy(() -> service.review(ME, 10, 5, stars(5, null), photos(6)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("tối đa 5 ảnh");
        verify(storage, never()).store(any(), anyInt());
        verify(query, never()).insert(anyInt(), anyInt(), anyInt(), anyInt(), any(), any());
    }

    @Test
    void imagesAlreadySentCountTowardsTheFiveButRemovedOnesDoNot() {
        when(query.productOf(10, ME, 5)).thenReturn(Optional.of(reviewed(NOW.minusDays(3))));
        when(query.activeImageIds(77)).thenReturn(List.of(1, 2, 3, 4));

        assertThatThrownBy(() -> service.review(ME, 10, 5, stars(4, null), photos(2)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("tối đa 5 ảnh");

        ReviewRequest request = stars(4, null);
        request.setRemoveImageIds(List.of(1));
        service.review(ME, 10, 5, request, photos(2));
        verify(query).removeImages(eq(77), argThat(ids -> ids.size() == 1 && ids.contains(1)), eq(NOW));
        verify(query, times(2)).addImage(eq(77), anyString(), eq(NOW));
    }

    @Test
    void anImageOfAnotherReviewCannotBeRemoved() {
        when(query.productOf(10, ME, 5)).thenReturn(Optional.of(reviewed(NOW.minusDays(3))));
        when(query.activeImageIds(77)).thenReturn(List.of(1));
        ReviewRequest request = stars(4, null);
        request.setRemoveImageIds(List.of(999));

        assertThatThrownBy(() -> service.review(ME, 10, 5, request, List.of()))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không thuộc");
        verify(query, never()).update(anyInt(), anyInt(), any(), any());
    }

    @Test
    void aReviewCanBeChangedForThirtyDays() {
        when(query.productOf(10, ME, 5)).thenReturn(Optional.of(reviewed(NOW.minusDays(29))));
        service.review(ME, 10, 5, stars(3, "Đổi ý"), List.of());
        verify(query).update(77, 3, "Đổi ý", NOW);
    }

    @Test
    void afterThirtyDaysTheReviewIsLocked() {
        ReviewQuery.ProductRow old = reviewed(NOW.minusDays(30).minusMinutes(1));
        when(query.productOf(10, ME, 5)).thenReturn(Optional.of(old));
        when(query.productsOf(10, ME)).thenReturn(List.of(old));

        assertThatThrownBy(() -> service.review(ME, 10, 5, stars(3, null), List.of()))
                .isInstanceOf(ConflictException.class).hasMessageContaining("30 ngày");
        verify(query, never()).update(anyInt(), anyInt(), any(), any());

        MyReviewItem item = service.myInvoiceProducts(ME, 10).get(0);
        assertThat(item.canReview()).isFalse();
        assertThat(item.blockedReason()).contains("30 ngày");
        assertThat(item.editableUntil()).isEqualTo(NOW.minusMinutes(1));
    }

    @Test
    void aProductReturnedInFullCannotBeReviewed() {
        when(query.productOf(10, ME, 5)).thenReturn(Optional.of(notReviewed(2)));

        assertThatThrownBy(() -> service.review(ME, 10, 5, stars(5, null), List.of()))
                .isInstanceOf(ConflictException.class).hasMessageContaining("trả lại");
        verify(query, never()).insert(anyInt(), anyInt(), anyInt(), anyInt(), any(), any());
    }

    @Test
    void aProductPartlyReturnedCanStillBeReviewed() {
        when(query.productOf(10, ME, 5)).thenReturn(Optional.of(notReviewed(1)));
        service.review(ME, 10, 5, stars(5, null), List.of());
        verify(query).insert(anyInt(), anyInt(), anyInt(), anyInt(), any(), any());
    }

    @Test
    void anInvoiceNotYetCompletedCannotBeReviewed() {
        assertThatThrownBy(() -> service.review(ME, 11, 5, stars(4, null), photos(1)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("hoàn thành");
        verify(query, never()).insert(anyInt(), anyInt(), anyInt(), anyInt(), any(), any());
        verify(storage, never()).store(any(), anyInt());
    }

    @Test
    void somebodyElsesInvoiceLooksMissing() {
        assertThatThrownBy(() -> service.review(ME, 12, 5, stars(4, null), List.of())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.myInvoiceProducts(ME, 12)).isInstanceOf(ResourceNotFoundException.class);
        verify(query, never()).insert(anyInt(), anyInt(), anyInt(), anyInt(), any(), any());
    }

    @Test
    void onlyAProductOfTheInvoiceCanBeReviewed() {
        when(query.productOf(10, ME, 6)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.review(ME, 10, 6, stars(4, null), List.of()))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không có trong đơn");
    }

    @Test
    void theProductsOfAnUnfinishedInvoiceAreListedButNotReviewable() {
        when(query.productsOf(11, ME)).thenReturn(List.of(notReviewed(0)));
        MyReviewItem item = service.myInvoiceProducts(ME, 11).get(0);
        assertThat(item.canReview()).isFalse();
        assertThat(item.blockedReason()).contains("hoàn thành");
    }

    @Test
    void myReviewListsMyImagesWithTheHiddenOnesMarked() {
        when(query.productsOf(10, ME)).thenReturn(List.of(reviewed(NOW.minusDays(1))));
        when(query.images(List.of(77), true)).thenReturn(Map.of(77, List.of(new ReviewImage(1, "/uploads/reviews/x.jpg", true))));

        MyReviewItem item = service.myInvoiceProducts(ME, 10).get(0);

        assertThat(item.canReview()).isTrue();
        assertThat(item.images()).singleElement().extracting(ReviewImage::hidden).isEqualTo(true);
    }

    @Test
    void theAverageCountsTheVisibleReviewsPerStar() {
        Map<Integer, Long> byStar = new LinkedHashMap<>(Map.of(5, 3L, 4, 1L, 3, 0L, 2, 0L, 1, 1L));
        when(query.countByStar(5)).thenReturn(byStar);
        when(query.countWithImages(5)).thenReturn(2L);

        ReviewSummary summary = service.summary(5);

        // (5*3 + 4 + 1) / 5 = 4,0
        assertThat(summary.count()).isEqualTo(5);
        assertThat(summary.average()).isEqualByComparingTo("4.0");
        assertThat(summary.withImages()).isEqualTo(2);
    }

    @Test
    void noReviewNoAverage() {
        when(query.countByStar(7)).thenReturn(new LinkedHashMap<>(Map.of(5, 0L, 4, 0L, 3, 0L, 2, 0L, 1, 0L)));
        assertThat(service.summary(7).average()).isNull();
    }

    @Test
    void theProductPageShowsOnlyVisibleImages() {
        when(query.visible(5, null, true, 0, 5)).thenReturn(List.of(
                new ReviewQuery.Row(77, 5, "Đẹp", "Nguyễn Văn An", "M / Kem", NOW.minusDays(2), NOW.minusDays(1))));
        when(query.images(List.of(77), false)).thenReturn(Map.of(77, List.of(new ReviewImage(1, "/uploads/reviews/x.jpg", false))));

        var page = service.reviews(5, null, true, 0, 5);

        assertThat(page.getItems()).singleElement().satisfies(view -> {
            assertThat(view.images()).hasSize(1);
            assertThat(view.edited()).isTrue();
            assertThat(view.reviewerName()).isEqualTo("Ng*** A.");
        });
    }

    @Test
    void theStarFilterIsBetweenOneAndFive() {
        assertThatThrownBy(() -> service.reviews(5, 6, false, 0, 5)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void namesAreMaskedOnTheProductPage() {
        assertThat(ReviewService.maskName("Nguyễn Văn An")).isEqualTo("Ng*** A.");
        assertThat(ReviewService.maskName("Linh")).isEqualTo("Li***");
        assertThat(ReviewService.maskName(" ")).isEqualTo("Khách hàng");
    }

    @Test
    void hidingAMissingReviewIsNotFound() {
        when(query.setVisible(3, false)).thenReturn(false);
        assertThatThrownBy(() -> service.setVisible(3, false)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void theShopHidesOneImage() {
        when(query.setImageHidden(8, true, 1, NOW)).thenReturn(true);
        service.setImageHidden(8, true, 1);
        verify(query).setImageHidden(8, true, 1, NOW);

        when(query.setImageHidden(9, true, 1, NOW)).thenReturn(false);
        assertThatThrownBy(() -> service.setImageHidden(9, true, 1)).isInstanceOf(ResourceNotFoundException.class);
    }
}
