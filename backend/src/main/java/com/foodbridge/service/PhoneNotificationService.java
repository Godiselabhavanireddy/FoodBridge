package com.foodbridge.service;

import com.foodbridge.entity.SmsNotificationLog;
import com.foodbridge.entity.User;
import com.foodbridge.repository.SmsNotificationLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PhoneNotificationService {

    private static final Logger log = LoggerFactory.getLogger(PhoneNotificationService.class);

    private final SmsNotificationLogRepository smsRepository;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @Value("${foodbridge.sms.enabled:true}")
    private boolean smsEnabled;

    @Value("${foodbridge.sms.provider:LOG}")
    private String provider;

    @Value("${foodbridge.sms.webhook-url:}")
    private String webhookUrl;

    @Value("${foodbridge.sms.twilio.account-sid:}")
    private String twilioAccountSid;

    @Value("${foodbridge.sms.twilio.auth-token:}")
    private String twilioAuthToken;

    @Value("${foodbridge.sms.twilio.from-number:}")
    private String twilioFromNumber;

    public PhoneNotificationService(SmsNotificationLogRepository smsRepository) {
        this.smsRepository = smsRepository;
    }

    @Transactional
    public SmsNotificationLog sendToUserPhone(
            User recipient,
            String eventType,
            String message,
            Long donationId,
            Long requestId) {

        if (!smsEnabled || recipient == null || !recipient.isEnabled() || !recipient.isNotificationsEnabled()) {
            return null;
        }

        String rawPhone = recipient.getPhone();
        if (rawPhone == null || rawPhone.isBlank()) {
            return null;
        }

        String normalizedPhone = normalizePhone(rawPhone);
        if (normalizedPhone.length() < 7) {
            return null;
        }

        String activeProvider = provider != null ? provider.trim().toUpperCase() : "LOG";
        String status = "DELIVERED_SIMULATED";
        String errorDetail = null;

        try {
            if ("TWILIO".equals(activeProvider)
                    && isPresent(twilioAccountSid)
                    && isPresent(twilioAuthToken)
                    && isPresent(twilioFromNumber)) {
                sendViaTwilio(normalizedPhone, message);
                status = "SENT";
            } else if ("WEBHOOK".equals(activeProvider) && isPresent(webhookUrl)) {
                sendViaWebhook(normalizedPhone, eventType, message, recipient.getFullName(), donationId, requestId);
                status = "SENT";
            } else {
                activeProvider = "LOCAL_GATEWAY";
                log.info("[SMS DISPATCH] To: {} ({}) | Event: {} | Message: {}",
                        normalizedPhone, recipient.getFullName(), eventType, message);
            }
        } catch (Exception ex) {
            status = "FAILED";
            errorDetail = ex.getMessage() != null && ex.getMessage().length() > 300
                    ? ex.getMessage().substring(0, 300)
                    : ex.getMessage();
            log.warn("Phone notification delivery failed for {}: {}", maskPhone(normalizedPhone), ex.getMessage());
        }

        SmsNotificationLog entry = new SmsNotificationLog();
        entry.setRecipientUserId(recipient.getId());
        entry.setRecipientName(recipient.getFullName());
        entry.setPhoneNumber(normalizedPhone);
        entry.setEventType(eventType != null ? eventType : "SYSTEM");
        entry.setMessage(message != null && message.length() > 500 ? message.substring(0, 500) : message);
        entry.setStatus(status);
        entry.setDeliveryStatus(status);
        entry.setProvider(activeProvider);
        entry.setErrorDetail(errorDetail);
        entry.setRelatedDonationId(donationId);
        entry.setRelatedRequestId(requestId);
        return smsRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public List<SmsNotificationLog> getLogsForUser(Long userId) {
        return smsRepository.findByRecipientUserIdOrderByCreatedAtDesc(userId);
    }

    @Transactional(readOnly = true)
    public List<SmsNotificationLog> getRecentLogs() {
        return smsRepository.findTop50ByOrderByCreatedAtDesc();
    }

    public static String maskPhone(String phone) {
        if (phone == null || phone.isBlank()) {
            return null;
        }
        String trimmed = phone.trim();
        if (trimmed.length() <= 4) {
            return trimmed;
        }
        return "******" + trimmed.substring(trimmed.length() - 4);
    }

    public static Map<String, Object> toMap(SmsNotificationLog item) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", item.getId());
        m.put("recipientUserId", item.getRecipientUserId());
        m.put("recipientName", item.getRecipientName());
        m.put("phoneNumber", maskPhone(item.getPhoneNumber()));
        m.put("eventType", item.getEventType());
        m.put("message", item.getMessage());
        m.put("deliveryStatus", item.getDeliveryStatus() != null ? item.getDeliveryStatus() : item.getStatus());
        m.put("provider", item.getProvider());
        m.put("relatedDonationId", item.getRelatedDonationId());
        m.put("relatedRequestId", item.getRelatedRequestId());
        m.put("createdAt", item.getCreatedAt() != null ? item.getCreatedAt() : item.getSentAt());
        return m;
    }

    private String normalizePhone(String raw) {
        String cleaned = raw.trim().replaceAll("[\\s\\-()]", "");
        if (cleaned.matches("^\\d{10}$")) {
            return "+91" + cleaned;
        }
        return cleaned;
    }

    private boolean isPresent(String value) {
        return value != null && !value.isBlank();
    }

    private void sendViaTwilio(String toPhone, String message) throws Exception {
        String form = "To=" + URLEncoder.encode(toPhone, StandardCharsets.UTF_8)
                + "&From=" + URLEncoder.encode(twilioFromNumber.trim(), StandardCharsets.UTF_8)
                + "&Body=" + URLEncoder.encode(message, StandardCharsets.UTF_8);

        String auth = Base64.getEncoder().encodeToString(
                (twilioAccountSid.trim() + ":" + twilioAuthToken.trim()).getBytes(StandardCharsets.UTF_8));

        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("https://api.twilio.com/2010-04-01/Accounts/"
                        + twilioAccountSid.trim() + "/Messages.json"))
                .header("Authorization", "Basic " + auth)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .timeout(Duration.ofSeconds(8))
                .POST(HttpRequest.BodyPublishers.ofString(form))
                .build();

        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            throw new IllegalStateException("Twilio returned HTTP " + res.statusCode());
        }
    }

    private void sendViaWebhook(
            String toPhone,
            String eventType,
            String message,
            String recipientName,
            Long donationId,
            Long requestId) throws Exception {
        String json = String.format(
                "{\"phoneNumber\":\"%s\",\"eventType\":\"%s\",\"message\":\"%s\",\"recipientName\":\"%s\",\"donationId\":%s,\"requestId\":%s}",
                escapeJson(toPhone),
                escapeJson(eventType),
                escapeJson(message),
                escapeJson(recipientName),
                donationId != null ? donationId : "null",
                requestId != null ? requestId : "null");

        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(webhookUrl.trim()))
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(8))
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            throw new IllegalStateException("SMS webhook returned HTTP " + res.statusCode());
        }
    }

    private String escapeJson(String val) {
        if (val == null) return "";
        return val.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "");
    }
}
