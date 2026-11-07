package com.lovetee.couple.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** The wish printed on the receipt of a customer in love. */
class CoupleLoveNoteTest {

    @Test
    void aComingMomentIsWished() {
        assertThat(CoupleLoveNote.text("Thư & Huy", 1091, new NextLoveMoment("Tròn 3 năm yêu", 1096, 5)))
                .isEqualTo("Chúc Thư & Huy sắp tròn 3 năm yêu! Còn 5 ngày nữa.");
    }

    @Test
    void theDayItselfIsCelebrated() {
        assertThat(CoupleLoveNote.text("Trang & Hải", 200, new NextLoveMoment("200 ngày bên nhau", 200, 0)))
                .startsWith("Chúc mừng Trang & Hải hôm nay 200 ngày bên nhau!");
    }

    @Test
    void farFromAMomentTheLoveDaysAreThanked() {
        assertThat(CoupleLoveNote.text(null, 1398, new NextLoveMoment("Tròn 4 năm yêu", 1461, 63)))
                .isEqualTo("Cảm ơn hai bạn · 1.398 ngày bên nhau. Mãi yêu nhau nhé!");
    }
}
