package com.example.tour.common.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.io.UnsupportedEncodingException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Gửi mail qua 1 trong 2 đường, chọn bằng app.mail.provider:
 *   smtp  → JavaMailSender (Gmail SMTP, như cũ) — dùng ở máy bạn
 *   brevo → HTTP API của Brevo — dùng khi server chặn cổng SMTP (Render free)
 * Các hàm public giữ nguyên chữ ký → nơi gọi không phải sửa.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {

    private static final String FROM_NAME = "VietTrip";

    private final JavaMailSender mailSender;
    private final BrevoMailClient brevo;
    private final CloudinaryClient cloud;

    @Value("${app.mail.from:${spring.mail.username}}")
    private String from;

    @Value("${app.mail.provider:smtp}")
    private String provider;

    private boolean useBrevo() {
        return "brevo".equalsIgnoreCase(provider.strip());
    }

    /**
     * @Async để request đăng ký không phải chờ gửi mail.
     * Cần @EnableAsync trên class main.
     */
    @Async
    public void sendVerificationEmail(String toEmail, String fullName, String verifyLink) {
        String text = "Xin chào " + fullName + ",\n\n" +
                "Cảm ơn bạn đã đăng ký tài khoản tại Booking Tour.\n" +
                "Nhấn vào link bên dưới để xác thực email và kích hoạt tài khoản:\n\n" +
                verifyLink + "\n\n" +
                "Link có hiệu lực trong 24 giờ.\n" +
                "Nếu bạn không đăng ký tài khoản này, hãy bỏ qua email.\n\n" +
                "Booking Tour Team";
        try {
            sendText(toEmail, "Xác thực tài khoản - Booking Tour", text);
        } catch (Exception e) {
            log.error("Gửi mail xác thực thất bại cho {}", toEmail, e);
        }
    }

    @Async
    public void sendPasswordResetEmail(String toEmail, String resetLink) {
        String text = "Xin chào,\n\n" +
                "Bạn đã yêu cầu đặt lại mật khẩu. Nhấn vào link bên dưới:\n\n" +
                resetLink + "\n\n" +
                "Link có hiệu lực trong 15 phút.\n" +
                "Nếu bạn không yêu cầu, hãy bỏ qua email này.\n\n" +
                "Booking Tour Team";
        try {
            sendText(toEmail, "Đặt lại mật khẩu - Booking Tour", text);
        } catch (Exception e) {
            log.error("Gửi mail reset password thất bại cho {}", toEmail, e);
        }
    }

    public void sendHtmlEmail(String to, String subject, String html) throws MessagingException, UnsupportedEncodingException {
        sendHtmlEmail(to, subject, html, Map.of());
    }

    /**
     * Gửi email HTML kèm ảnh nhúng. Trong HTML dùng <img src="cid:TÊN">, Map: TÊN → byte[] PNG.
     * SMTP: ảnh nhúng inline như cũ.
     * Brevo: API không hỗ trợ "cid:" → upload ảnh lên Cloudinary và thay "cid:TÊN" bằng URL ảnh;
     *        chưa cấu hình Cloudinary thì gửi ảnh thành file đính kèm.
     */
    public void sendHtmlEmail(String to, String subject, String html, Map<String, byte[]> inlineImages)
            throws MessagingException, UnsupportedEncodingException {
        if (useBrevo()) {
            sendHtmlViaBrevo(to, subject, html, inlineImages);
            return;
        }

        boolean multipart = !inlineImages.isEmpty();
        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, multipart, "UTF-8");
        helper.setFrom(from, FROM_NAME);
        helper.setTo(to);
        helper.setSubject(subject);
        helper.setText(html, true);
        for (Map.Entry<String, byte[]> img : inlineImages.entrySet()) {
            helper.addInline(img.getKey(), new ByteArrayResource(img.getValue()), "image/png");
        }
        mailSender.send(message);
    }

    // =====================================================================

    private void sendText(String to, String subject, String text) throws MessagingException, UnsupportedEncodingException {
        if (useBrevo()) {
            try {
                brevo.send(from, FROM_NAME, to, subject, null, text, List.of());
            } catch (RuntimeException e) {
                throw new MessagingException("Brevo gửi mail thất bại", e);
            }
            return;
        }
        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
        helper.setFrom(from, FROM_NAME);
        helper.setTo(to);
        helper.setSubject(subject);
        helper.setText(text, false);
        mailSender.send(message);
    }

    private void sendHtmlViaBrevo(String to, String subject, String html, Map<String, byte[]> inlineImages)
            throws MessagingException {
        List<Map<String, String>> attachments = new ArrayList<>();
        try {
            for (Map.Entry<String, byte[]> img : inlineImages.entrySet()) {
                String cid = "cid:" + img.getKey();
                if (cloud.isEnabled()) {
                    String id = UUID.randomUUID().toString();
                    String url = cloud.upload(img.getValue(), "email", id, id + ".png");
                    html = html.replace(cid, url);
                } else {
                    attachments.add(Map.of(
                            "name", img.getKey() + ".png",
                            "content", Base64.getEncoder().encodeToString(img.getValue())));
                }
            }
            brevo.send(from, FROM_NAME, to, subject, html, null, attachments);
        } catch (RuntimeException e) {
            throw new MessagingException("Brevo gửi mail thất bại", e);
        }
    }
}
