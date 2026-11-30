package com.lovetee.review;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.review.ReviewDtos.MyReviewItem;
import com.lovetee.review.ReviewDtos.ReviewRequest;
import com.lovetee.review.ReviewDtos.ReviewSummary;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Đánh giá sản phẩm: who may review, and what the product page shows. */
class ReviewServiceTest {

    private static final int ME = 30;
    private final ReviewQuery query = mock(ReviewQuery.class);
    private final ReviewService service = new ReviewService(query);

    @BeforeEach
    void setUp() {
        when(query.invoice(10)).thenReturn(Optional.of(new ReviewQuery.InvoiceOwner(ME, "completed")));
        when(query.invoice(11)).thenReturn(Optional.of(new ReviewQuery.InvoiceOwner(ME, "shipping")));
        when(query.invoice(12)).thenReturn(Optional.of(new ReviewQuery.InvoiceOwner(99, "completed")));
        when(query.invoiceHasProduct(10, 5)).thenReturn(true);
        when(query.productsOf(eq(10), eq(ME), anyBoolean())).thenReturn(List.of(new MyReviewItem(5, "Áo thun đôi", "M / Trắng",
                true, 1, 5, "Đẹp", false, LocalDateTime.of(2026, 11, 29, 9, 0))));
    }

    private static ReviewRequest stars(int rating, String comment) {
        ReviewRequest request = new ReviewRequest();
        request.setRating(rating);
        request.setComment(comment);
        return request;
    }

    @Test
    void aCustomerReviewsAProductOfTheirCompletedInvoice() {
        MyReviewItem saved = service.review(ME, 10, 5, stars(5, "  Đẹp  "));

        verify(query).upsert(ME, 10, 5, 5, "Đẹp");
        assertThat(saved.rating()).isEqualTo(5);
    }

    @Test
    void anInvoiceNotYetCompletedCannotBeReviewed() {
        assertThatThrownBy(() -> service.review(ME, 11, 5, stars(4, null)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("hoàn thành");
        verify(query, never()).upsert(anyInt(), anyInt(), anyInt(), anyInt(), any());
    }

    @Test
    void somebodyElsesInvoiceLooksMissing() {
        assertThatThrownBy(() -> service.review(ME, 12, 5, stars(4, null))).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.myInvoiceProducts(ME, 12)).isInstanceOf(ResourceNotFoundException.class);
        verify(query, never()).upsert(anyInt(), anyInt(), anyInt(), anyInt(), any());
    }

    @Test
    void onlyAProductOfTheInvoiceCanBeReviewed() {
        assertThatThrownBy(() -> service.review(ME, 10, 6, stars(4, null)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không có trong đơn");
    }

    @Test
    void theProductsOfAnUnfinishedInvoiceAreListedButNotReviewable() {
        service.myInvoiceProducts(ME, 11);
        verify(query).productsOf(11, ME, false);
    }

    @Test
    void theAverageCountsTheVisibleReviewsPerStar() {
        Map<Integer, Long> byStar = new LinkedHashMap<>(Map.of(5, 3L, 4, 1L, 3, 0L, 2, 0L, 1, 1L));
        when(query.countByStar(5)).thenReturn(byStar);

        ReviewSummary summary = service.summary(5);

        // (5*3 + 4 + 1) / 5 = 4,0
        assertThat(summary.count()).isEqualTo(5);
        assertThat(summary.average()).isEqualByComparingTo("4.0");
    }

    @Test
    void noReviewNoAverage() {
        when(query.countByStar(7)).thenReturn(new LinkedHashMap<>(Map.of(5, 0L, 4, 0L, 3, 0L, 2, 0L, 1, 0L)));
        assertThat(service.summary(7).average()).isNull();
    }

    @Test
    void theStarFilterIsBetweenOneAndFive() {
        assertThatThrownBy(() -> service.reviews(5, 6, 0, 5)).isInstanceOf(BadRequestException.class);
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
}
