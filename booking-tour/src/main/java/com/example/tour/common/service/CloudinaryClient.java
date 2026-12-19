package com.example.tour.common.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * Gọi thẳng REST API của Cloudinary (signed upload), không cần thêm thư viện SDK.
 *   Upload: POST https://api.cloudinary.com/v1_1/{cloud}/image/upload
 *   Xoá:    POST https://api.cloudinary.com/v1_1/{cloud}/image/destroy
 * Chữ ký = SHA-1( các tham số xếp theo a→z nối "k=v&k=v" + api_secret ).
 */
@Slf4j
@Component
public class CloudinaryClient {

    private final RestClient http;
    private final String cloudName;
    private final String apiKey;
    private final String apiSecret;
    private final String rootFolder;

    public CloudinaryClient(RestClient.Builder builder,
                            @Value("${cloudinary.cloud-name:}") String cloudName,
                            @Value("${cloudinary.api-key:}") String apiKey,
                            @Value("${cloudinary.api-secret:}") String apiSecret,
                            @Value("${cloudinary.folder:viettrip}") String rootFolder) {
        this.cloudName = cloudName.strip();
        this.apiKey = apiKey.strip();
        this.apiSecret = apiSecret.strip();
        this.rootFolder = rootFolder.strip();
        this.http = builder.baseUrl("https://api.cloudinary.com/v1_1/" + this.cloudName).build();
    }

    /** Đã điền đủ cloud-name / api-key / api-secret chưa */
    public boolean isEnabled() {
        return !cloudName.isEmpty() && !apiKey.isEmpty() && !apiSecret.isEmpty();
    }

    /**
     * Upload ảnh, trả về URL https công khai (secure_url).
     * Ảnh nằm ở {rootFolder}/{folder}/{publicId}, ví dụ viettrip/tours/3f2a...
     */
    public String upload(byte[] bytes, String folder, String publicId, String filename) {
        Map<String, String> params = new TreeMap<>();
        params.put("folder", rootFolder + "/" + folder);
        params.put("public_id", publicId);
        params.put("timestamp", String.valueOf(Instant.now().getEpochSecond()));

        MultiValueMap<String, Object> body = signedBody(params);
        body.add("file", new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {   // multipart cần tên file, nếu không Cloudinary coi là chuỗi
                return filename;
            }
        });

        Map<?, ?> res = http.post()
                .uri("/image/upload")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(body)
                .retrieve()
                .body(Map.class);

        Object url = res == null ? null : res.get("secure_url");
        if (url == null) {
            throw new IllegalStateException("Cloudinary không trả về secure_url: " + res);
        }
        return url.toString();
    }

    /** URL này có phải ảnh trên Cloudinary của mình không */
    public boolean isOwnUrl(String url) {
        return isEnabled() && url != null && url.startsWith("https://res.cloudinary.com/" + cloudName + "/");
    }

    /** Xoá ảnh theo URL đã lưu trong DB */
    public void delete(String url) {
        Map<String, String> params = new TreeMap<>();
        params.put("public_id", publicIdFromUrl(url));
        params.put("timestamp", String.valueOf(Instant.now().getEpochSecond()));

        Map<?, ?> res = http.post()
                .uri("/image/destroy")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(signedBody(params))
                .retrieve()
                .body(Map.class);
        log.debug("Cloudinary destroy {} → {}", url, res);
    }

    // =====================================================================

    /** Tham số + api_key + signature, sẵn sàng gửi dạng multipart */
    private MultiValueMap<String, Object> signedBody(Map<String, String> sortedParams) {
        String toSign = sortedParams.entrySet().stream()
                .map(e -> e.getKey() + "=" + e.getValue())
                .collect(Collectors.joining("&")) + apiSecret;

        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        sortedParams.forEach(body::add);
        body.add("api_key", apiKey);
        body.add("signature", sha1Hex(toSign));
        return body;
    }

    /**
     * https://res.cloudinary.com/{cloud}/image/upload/v1734400000/viettrip/tours/abc.jpg
     *   → viettrip/tours/abc   (bỏ phần version "v123/" và đuôi file)
     */
    static String publicIdFromUrl(String url) {
        String rest = url.substring(url.indexOf("/upload/") + "/upload/".length());
        rest = rest.replaceFirst("^v\\d+/", "");
        int dot = rest.lastIndexOf('.');
        return dot > 0 ? rest.substring(0, dot) : rest;
    }

    private static String sha1Hex(String s) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
