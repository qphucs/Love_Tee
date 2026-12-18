package com.lovetee.mail;

import com.lovetee.common.util.MoneyFormat;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskExecutor;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * "Thiệp cảm ơn" emailed once per online order: right after a cash-on-delivery / wallet order, after the money arrived
 * for a bank transfer. Sent in the background after the order's transaction commits; any mail problem is only logged
 * (the order never fails because of it). Nothing is sent while MAIL_USERNAME / MAIL_APP_PASSWORD are not set.
 */
@Slf4j
@Service
public class OrderThankYouMail {

    static final String TEMPLATE = "mail/order-thank-you";
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy");

    private final OrderMailQuery query;
    private final ObjectProvider<JavaMailSender> mailSender;
    private final ITemplateEngine templates;
    private final TaskExecutor executor;
    private final Clock clock;
    private final String username;
    private final String password;
    private final String fromName;
    private final String shopUrl;

    public OrderThankYouMail(OrderMailQuery query, ObjectProvider<JavaMailSender> mailSender, ITemplateEngine templates,
                             @Qualifier("applicationTaskExecutor") TaskExecutor executor, Clock clock,
                             @Value("${spring.mail.username:}") String username,
                             @Value("${spring.mail.password:}") String password,
                             @Value("${lovetee.mail.from-name:LoveTee}") String fromName,
                             @Value("${lovetee.mail.shop-url:http://localhost:5173}") String shopUrl) {
        this.query = query;
        this.mailSender = mailSender;
        this.templates = templates;
        this.executor = executor;
        this.clock = clock;
        this.username = username;
        this.password = password;
        this.fromName = fromName;
        this.shopUrl = shopUrl.endsWith("/") ? shopUrl.substring(0, shopUrl.length() - 1) : shopUrl;
    }

    public boolean enabled() {
        return !username.isBlank() && !password.isBlank() && mailSender.getIfAvailable() != null;
    }

    /** Sends the card once the current transaction is committed (at once when there is none). */
    public void sendAfterCommit(Long invoiceId) {
        if (invoiceId == null) {
            return;
        }
        if (!enabled()) {
            log.info("Mail chưa cấu hình (MAIL_USERNAME / MAIL_APP_PASSWORD): bỏ qua thiệp cảm ơn đơn #{}", invoiceId);
            return;
        }
        long id = invoiceId;
        Runnable task = () -> executor.execute(() -> send(id));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }

    /** Sends the card of this order now if it was not sent yet. */
    void send(long invoiceId) {
        Optional<OrderMailQuery.Order> pending = query.pendingOrder(invoiceId);
        if (pending.isEmpty() || !query.claim(invoiceId, LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS))) {
            return;
        }
        OrderMailQuery.Order order = pending.get();
        try {
            JavaMailSender sender = mailSender.getObject();
            MimeMessage message = sender.createMimeMessage();
            // multipart/alternative: a plain-text copy next to the HTML (mail filters distrust HTML-only messages)
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(new InternetAddress(username, fromName, StandardCharsets.UTF_8.name()));
            helper.setTo(order.email());
            if (storeEmail(order) != null) {
                helper.setReplyTo(storeEmail(order));
            }
            helper.setSubject(subject(order));
            Map<String, Object> model = model(order);
            helper.setText(plainText(model), render(model));
            sender.send(message);
            log.info("Đã gửi thiệp cảm ơn đơn {} tới khách", order.invoiceCode());
        } catch (Exception e) {
            query.release(invoiceId);
            log.warn("Không gửi được thiệp cảm ơn đơn {}: {}", order.invoiceCode(), e.getMessage());
        }
    }

    static String subject(OrderMailQuery.Order order) {
        return "Cảm ơn bạn đã đặt hàng tại LoveTee - Đơn " + order.invoiceCode();
    }

    private String storeEmail(OrderMailQuery.Order order) {
        return query.store().map(OrderMailQuery.Store::email).filter(email -> email != null && email.contains("@"))
                .orElse(null);
    }

    private Map<String, Object> model(OrderMailQuery.Order order) {
        return model(order, query.lines(order.invoiceId()), query.payments(order.invoiceId()),
                query.store().orElse(new OrderMailQuery.Store("LoveTee", null, null, null, null)));
    }

    /** HTML of the card (also used by the tests to preview it). */
    String render(OrderMailQuery.Order order) {
        return render(model(order));
    }

    private String render(Map<String, Object> model) {
        Context context = new Context();
        context.setVariables(model);
        return templates.process(TEMPLATE, context);
    }

    /** The same card as plain text, for mail apps without HTML. */
    @SuppressWarnings("unchecked")
    static String plainText(Map<String, Object> model) {
        StringBuilder text = new StringBuilder();
        text.append("Cảm ơn bạn, ").append(model.get("firstName")).append("!\n\n");
        text.append("Đơn hàng ").append(model.get("invoiceCode")).append(" (đặt lúc ").append(model.get("createdAt"))
                .append(") đã được ghi nhận. LoveTee sẽ gói ghém thật kỹ và gửi đi sớm nhất có thể.\n\n");
        text.append("ĐƠN HÀNG\n");
        for (Map<String, Object> line : (List<Map<String, Object>>) model.get("lines")) {
            text.append("- ").append(line.get("name"));
            if (line.get("option") != null) {
                text.append(" (").append(line.get("option")).append(")");
            }
            text.append(" x").append(line.get("quantity")).append(": ").append(line.get("price")).append("\n");
        }
        text.append("\nTạm tính: ").append(model.get("subtotal")).append("\n");
        if (model.get("customizationFee") != null) {
            text.append("Phí in theo yêu cầu: ").append(model.get("customizationFee")).append("\n");
        }
        if (model.get("discount") != null) {
            text.append("Giảm giá: ").append(model.get("discount")).append("\n");
        }
        text.append("Phí giao hàng: ").append(model.get("shippingFee")).append("\n");
        text.append("Tổng cộng: ").append(model.get("grandTotal")).append("\n");
        text.append("Thanh toán: ").append(model.get("payment")).append("\n\n");
        text.append("GIAO TỚI\n").append(model.get("receiverName")).append(" - ").append(model.get("receiverPhone"))
                .append("\n").append(model.get("receiverAddress")).append("\n\n");
        text.append("Xem đơn hàng: ").append(model.get("orderUrl")).append("\n\n");
        if (model.get("storePhone") != null) {
            text.append("Cần hỗ trợ? Hotline ").append(model.get("storePhone")).append("\n");
        }
        text.append("Thương mến, ").append(model.get("storeName")).append("\n");
        return text.toString();
    }

    Map<String, Object> model(OrderMailQuery.Order order, List<OrderMailQuery.Line> lines,
                              List<OrderMailQuery.Payment> payments, OrderMailQuery.Store store) {
        Map<String, Object> model = new LinkedHashMap<>();
        model.put("customerName", firstNonBlank(order.customerName(), "bạn"));
        model.put("firstName", givenName(order.customerName(), "bạn"));
        model.put("partnerName", blankToNull(order.partnerName()));
        model.put("partnerFirstName", givenName(order.partnerName(), "người ấy"));
        model.put("itemCount", lines.stream().filter(line -> !line.gift()).mapToInt(OrderMailQuery.Line::quantity).sum());
        model.put("invoiceCode", order.invoiceCode());
        model.put("createdAt", order.createdAt().format(DATE_TIME));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (OrderMailQuery.Line line : lines) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("name", line.productName());
            row.put("option", blankToNull(line.option()));
            row.put("quantity", line.quantity());
            row.put("price", line.gift() ? "Quà tặng" : MoneyFormat.vnd(line.lineTotal()));
            row.put("gift", line.gift());
            rows.add(row);
        }
        model.put("lines", rows);
        model.put("subtotal", MoneyFormat.vnd(order.subtotal()));
        model.put("customizationFee", positive(order.customizationFee()) ? MoneyFormat.vnd(order.customizationFee()) : null);
        model.put("discount", positive(order.discount()) ? "-" + MoneyFormat.vnd(order.discount()) : null);
        model.put("shippingFee", positive(order.shippingFee()) ? MoneyFormat.vnd(order.shippingFee()) : "Miễn phí");
        model.put("grandTotal", MoneyFormat.vnd(order.grandTotal()));
        model.put("payment", paymentText(payments));
        model.put("receiverName", order.receiverName());
        model.put("receiverPhone", order.receiverPhone());
        model.put("receiverAddress", order.receiverAddress());
        model.put("note", blankToNull(order.note()));
        model.put("orderUrl", shopUrl + "/me/orders/" + order.invoiceId());
        model.put("shopUrl", shopUrl);
        model.put("storeName", firstNonBlank(store.name(), "LoveTee"));
        model.put("storePhone", blankToNull(store.phone()));
        model.put("storeEmail", blankToNull(store.email()));
        model.put("storeAddress", blankToNull(store.address()));
        model.put("storeFooter", blankToNull(store.footer()));
        return model;
    }

    /** "Ví LoveTee 100.000 ₫ · Thanh toán khi nhận hàng 250.000 ₫" (one method: its name only). */
    static String paymentText(List<OrderMailQuery.Payment> payments) {
        List<OrderMailQuery.Payment> used = payments.stream().filter(p -> !"failed".equals(p.status())).toList();
        if (used.isEmpty()) {
            return "Thanh toán khi nhận hàng";
        }
        if (used.size() == 1) {
            return methodName(used.get(0).method()) + (isPaid(used.get(0)) ? " (đã thanh toán)" : "");
        }
        List<String> parts = new ArrayList<>();
        for (OrderMailQuery.Payment payment : used) {
            parts.add(methodName(payment.method()) + " " + MoneyFormat.vnd(payment.amount()));
        }
        return String.join(" · ", parts);
    }

    private static boolean isPaid(OrderMailQuery.Payment payment) {
        return "success".equals(payment.status()) && !"cod".equals(payment.method());
    }

    static String methodName(String method) {
        return switch (method == null ? "" : method) {
            case "cod" -> "Thanh toán khi nhận hàng (COD)";
            case "wallet" -> "Ví LoveTee";
            default -> "Chuyển khoản ngân hàng";
        };
    }

    /** Vietnamese names end with the given name: "Bùi Anh Khoa" -> "Khoa". */
    static String givenName(String fullName, String fallback) {
        if (fullName == null || fullName.isBlank()) {
            return fallback;
        }
        String[] words = fullName.trim().split("\\s+");
        return words[words.length - 1];
    }

    private static boolean positive(BigDecimal value) {
        return value != null && value.signum() > 0;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String firstNonBlank(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }
}
