package com.foodbridge.service;

import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.QrVerification;
import com.foodbridge.repository.FoodDonationRepository;
import com.foodbridge.repository.QrVerificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class DonationLifecycleScheduler {

    private static final Logger log = LoggerFactory.getLogger(DonationLifecycleScheduler.class);

    private final FoodDonationRepository donationRepository;
    private final QrVerificationRepository qrRepository;
    private final NotificationService notificationService;

    public DonationLifecycleScheduler(
            FoodDonationRepository donationRepository,
            QrVerificationRepository qrRepository,
            NotificationService notificationService) {
        this.donationRepository = donationRepository;
        this.qrRepository = qrRepository;
        this.notificationService = notificationService;
    }

    @Scheduled(fixedDelay = 60000, initialDelay = 15000)
    @Transactional
    public void sweepExpiredListingsAndTokens() {
        LocalDateTime now = LocalDateTime.now();

        List<FoodDonation> expiredDonations =
                donationRepository.findByStatusAndExpiryAtBefore("AVAILABLE", now);
        if (!expiredDonations.isEmpty()) {
            for (FoodDonation donation : expiredDonations) {
                donation.setStatus("EXPIRED");
                donationRepository.save(donation);
                notificationService.broadcastAvailabilityChange("DONATION_EXPIRED", donation);
                if (donation.getDonor() != null) {
                    notificationService.createNotification(
                            donation.getDonor(),
                            "Listing Expired: " + donation.getFoodName(),
                            "The pickup window has closed and this listing is no longer shown as available.",
                            "EXPIRY_WARNING",
                            "NORMAL",
                            null,
                            donation.getId(),
                            null);
                }
            }
            log.info("Marked {} expired food donation(s) as EXPIRED", expiredDonations.size());
        }

        List<QrVerification> expiredQrs =
                qrRepository.findByStatusAndExpiresAtBefore("ACTIVE", now);
        if (!expiredQrs.isEmpty()) {
            for (QrVerification qr : expiredQrs) {
                qr.setStatus("EXPIRED");
            }
            qrRepository.saveAll(expiredQrs);
            log.info("Marked {} expired QR token(s) as EXPIRED", expiredQrs.size());
        }
    }
}
