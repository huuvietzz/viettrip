package com.example.tour.common.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Gửi mail qua HTTP API của Brevo (cổng 443) thay cho SMTP (587 bị Render free chặn).
 *   POST https://api.brevo.com/v3/smtp/email   header: api-key
 * Địa chỉ người gửi (sender) phải được xác minh trong Brevo → Senders.
 */
@Component
public class BrevoMailClient {

    private final RestClient http;
    private final String apiKey;

    public BrevoMailClient(RestClient.Builder builder, @Value("${brevo.api-key:}") String apiKey) {
        this.apiKey = apiKey.strip();
        this.http = builder
                .baseUrl("https://api.brevo.com/v3")
                .defaultHeader("api-key", this.apiKey)
                .build();
    }

    public boolean isEnabled() {
        return !apiKey.isEmpty();
    }

    /**
     * @param html        nội dung HTML (null nếu chỉ gửi chữ)
     * @param text        nội dung chữ thường (null nếu chỉ gửi HTML)
     * @param attachments mỗi phần tử: { "name": "qr.png", "content": base64 }
     */
    public void send(String fromEmail, String fromName, String to, String subject,
                     String html, String text, List<Map<String, String>> attachments) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sender", Map.of("email", fromEmail, "name", fromName));
        body.put("to", List.of(Map.of("email", to)));
        body.put("subject", subject);
        if (html != null) body.put("htmlContent", html);
        if (text != null) body.put("textContent", text);
        if (attachments != null && !attachments.isEmpty()) body.put("attachment", attachments);

        http.post()
                .uri("/smtp/email")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();   // 4xx / 5xx → ném RestClientResponseException
    }
}
