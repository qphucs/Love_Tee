package com.lovetee.mail;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

class OrderThankYouMailTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-18T03:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    private final OrderMailQuery query = mock(OrderMailQuery.class);
    private final JavaMailSender sender = mock(JavaMailSender.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<JavaMailSender> senders = mock(ObjectProvider.class);
    private final SpringTemplateEngine templates = new SpringTemplateEngine();

    @BeforeEach
    void setUp() {
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        templates.setTemplateResolver(resolver);
        when(senders.getIfAvailable()).thenReturn(sender);
        when(senders.getObject()).thenReturn(sender);
        when(sender.createMimeMessage()).thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
        when(query.lines(anyLong())).thenReturn(List.of(
                new OrderMailQuery.Line("Áo hoodie LoveTee Heart", "Đỏ / M", 2, new BigDecimal("350000"), new BigDecimal("700000"), false),
                new OrderMailQuery.Line("Móc khoá đôi", null, 1, BigDecimal.ZERO, BigDecimal.ZERO, true)));
        when(query.payments(anyLong())).thenReturn(List.of(new OrderMailQuery.Payment("cod", new BigDecimal("730000"), "pending")));
        when(query.store()).thenReturn(Optional.of(new OrderMailQuery.Store("LoveTee", "0901234567", "shop@lovetee.vn",
                "12 Hàng Bài, Hà Nội", "Cảm ơn bạn đã ghé LoveTee!")));
    }

    private OrderThankYouMail mail(String user, String password) {
        return new OrderThankYouMail(query, senders, templates, Runnable::run, CLOCK, user, password, "LoveTee",
                "http://localhost:5173/");
    }

    private static OrderMailQuery.Order order(String partner) {
        return new OrderMailQuery.Order(42L, "INV202612180042", LocalDateTime.of(2026, 12, 18, 9, 30), "Bùi Anh Khoa",
                "khach@example.com", partner, "Bùi Anh Khoa", "0912345678", "5 Láng Hạ, Đống Đa, Hà Nội",
                new BigDecimal("700000"), BigDecimal.ZERO, new BigDecimal("0"), new BigDecimal("30000"),
                new BigDecimal("730000"), null);
    }

    @Test
    void sendsTheCardOnceToTheCustomer() throws Exception {
        when(query.pendingOrder(42L)).thenReturn(Optional.of(order("Lê Thu Hà")));
        when(query.claim(eq(42L), any())).thenReturn(true);

        mail("shop@gmail.com", "app-pass").sendAfterCommit(42L);

        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(sent.capture());
        MimeMessage message = sent.getValue();
        assertThat(message.getSubject()).contains("INV202612180042");
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo("khach@example.com");
        message.saveChanges();
        String text = part(message, "text/plain");
        String html = part(message, "text/html");
        assertThat(text).contains("Cảm ơn bạn, Khoa!", "Tổng cộng: 730.000", "http://localhost:5173/me/orders/42");
        assertThat(message.getSubject()).doesNotContain("💌");
        assertThat(message.getReplyTo()[0].toString()).isEqualTo("shop@lovetee.vn");
        assertThat(html).contains("Cảm ơn bạn, <span", ">Khoa</span>", "♥ Dành tặng Khoa &amp; Hà", "Áo hoodie LoveTee Heart",
                "Đỏ / M · Số lượng 2", "Quà tặng", "730.000", "Thanh toán khi nhận hàng (COD)",
                "http://localhost:5173/me/orders/42", "tel:0901234567", "2 sản phẩm");
        assertThat(html).doesNotContain("Đang giao");
        verify(query, never()).release(anyLong());
    }

    @Test
    void nothingIsSentWithoutTheMailSettings() {
        mail("", "").sendAfterCommit(42L);

        verifyNoInteractions(query);
        verify(sender, never()).send(any(MimeMessage.class));
    }

    @Test
    void anOrderAlreadySentOrWithoutEmailIsSkipped() {
        when(query.pendingOrder(42L)).thenReturn(Optional.of(order(null)));
        when(query.claim(eq(42L), any())).thenReturn(false); // another thread sent it
        when(query.pendingOrder(43L)).thenReturn(Optional.empty()); // counter sale, no email, or already sent

        OrderThankYouMail mail = mail("shop@gmail.com", "app-pass");
        mail.sendAfterCommit(42L);
        mail.sendAfterCommit(43L);
        mail.sendAfterCommit(null);

        verify(sender, never()).send(any(MimeMessage.class));
        verify(query, never()).claim(eq(43L), any());
    }

    @Test
    void aMailErrorOnlyReleasesTheOrderForALaterTry() {
        when(query.pendingOrder(42L)).thenReturn(Optional.of(order(null)));
        when(query.claim(eq(42L), any())).thenReturn(true);
        doThrow(new MailSendException("SMTP down")).when(sender).send(any(MimeMessage.class));

        mail("shop@gmail.com", "app-pass").sendAfterCommit(42L); // no exception reaches the order

        verify(query).release(42L);
    }

    @Test
    void aCardWithoutCoupleWishesTheCustomerAndTheirLovedOne() throws Exception {
        String html = mail("shop@gmail.com", "app-pass").render(order(null));

        assertThat(html).contains("người thương").doesNotContain("Dành tặng");
        assertThat(OrderThankYouMail.givenName("  Bùi   Anh Khoa ", "bạn")).isEqualTo("Khoa");
        assertThat(OrderThankYouMail.givenName(null, "bạn")).isEqualTo("bạn");
        // preview of the card: target/thiep-cam-on.html
        Files.writeString(Path.of("target", "thiep-cam-on.html"),
                mail("shop@gmail.com", "app-pass").render(order("Lê Thu Hà")), StandardCharsets.UTF_8);
    }

    @Test
    void paymentTextNamesEachMethod() {
        assertThat(OrderThankYouMail.paymentText(List.of(new OrderMailQuery.Payment("wallet", new BigDecimal("730000"), "success"))))
                .isEqualTo("Ví LoveTee (đã thanh toán)");
        assertThat(OrderThankYouMail.paymentText(List.of(
                new OrderMailQuery.Payment("wallet", new BigDecimal("100000"), "success"),
                new OrderMailQuery.Payment("bank_transfer", new BigDecimal("630000"), "success"))))
                .isEqualTo("Ví LoveTee 100.000 ₫ · Chuyển khoản ngân hàng 630.000 ₫");
    }

    /** First body part of the given type, searched through the nested multiparts. */
    private static String part(jakarta.mail.Part part, String type) throws Exception {
        if (part.isMimeType(type)) {
            return (String) part.getContent();
        }
        if (part.getContent() instanceof jakarta.mail.Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String found = part(multipart.getBodyPart(i), type);
                if (found != null) {
                    return found;
                }
            }
        }
        return null;
    }
}
