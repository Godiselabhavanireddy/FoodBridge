package com.foodbridge;

import com.foodbridge.dto.FoodDonationRequest;
import com.foodbridge.entity.FoodDonation;
import com.foodbridge.entity.FoodRequest;
import com.foodbridge.entity.Notification;
import com.foodbridge.entity.QrVerification;
import com.foodbridge.entity.SmsNotificationLog;
import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.repository.FoodAllocationRepository;
import com.foodbridge.repository.FoodDonationRepository;
import com.foodbridge.repository.FoodRequestRepository;
import com.foodbridge.repository.NotificationRepository;
import com.foodbridge.repository.QrVerificationRepository;
import com.foodbridge.repository.SmsNotificationLogRepository;
import com.foodbridge.repository.UserRepository;
import com.foodbridge.service.AiPredictionService;
import com.foodbridge.service.DonationLifecycleScheduler;
import com.foodbridge.service.FoodDonationService;
import com.foodbridge.service.FoodRequestService;
import com.foodbridge.service.NotificationService;
import com.foodbridge.service.PhoneNotificationService;
import com.foodbridge.service.QrVerificationService;
import org.springframework.test.util.ReflectionTestUtils;
import com.foodbridge.util.GeoUtils;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FoodBridgeServicesTest {

    @Mock
    private FoodDonationRepository foodDonationRepository;

    @Mock
    private FoodRequestRepository foodRequestRepository;

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private QrVerificationRepository qrVerificationRepository;

    @Mock
    private FoodAllocationRepository foodAllocationRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private SmsNotificationLogRepository smsNotificationLogRepository;

    @InjectMocks
    private NotificationService notificationService;

    @Test
    void geoUtilsCalculatesHaversineDistanceAccurately() {
        // Indiranagar to Koramangala (~5 km)
        Double dist = GeoUtils.calculateDistanceKm(12.9784, 77.6408, 12.9352, 77.6245);
        assertNotNull(dist);
        assertTrue(dist > 4.0 && dist < 6.5, "Expected ~5.1 km, got " + dist);
        assertNull(GeoUtils.calculateDistanceKm(null, 77.6, 12.9, 77.6));
    }

    @Test
    void donationServiceFiltersExpiredAndOutOfRadiusListings() {
        FoodDonationService service =
                new FoodDonationService(foodDonationRepository, notificationService);

        User donor = new User();
        donor.setId(1L);
        donor.setFullName("Fresh Kitchen");
        donor.setRole(UserRole.DONOR);

        FoodDonation nearbyValid = new FoodDonation();
        nearbyValid.setId(10L);
        nearbyValid.setFoodName("Veg Biryani");
        nearbyValid.setCategory("COOKED FOOD");
        nearbyValid.setQuantity(10.0);
        nearbyValid.setUnit("KG");
        nearbyValid.setStatus("AVAILABLE");
        nearbyValid.setLatitude(12.9784);
        nearbyValid.setLongitude(77.6408);
        nearbyValid.setExpiryAt(LocalDateTime.now().plusHours(4));
        nearbyValid.setDonor(donor);

        FoodDonation farAway = new FoodDonation();
        farAway.setId(11L);
        farAway.setFoodName("Mumbai Bakery");
        farAway.setCategory("BAKERY");
        farAway.setQuantity(5.0);
        farAway.setUnit("BOXES");
        farAway.setStatus("AVAILABLE");
        farAway.setLatitude(19.0596);
        farAway.setLongitude(72.8295);
        farAway.setExpiryAt(LocalDateTime.now().plusHours(6));
        farAway.setDonor(donor);

        FoodDonation expired = new FoodDonation();
        expired.setId(12L);
        expired.setFoodName("Expired Salad");
        expired.setCategory("COOKED FOOD");
        expired.setQuantity(3.0);
        expired.setUnit("KG");
        expired.setStatus("AVAILABLE");
        expired.setLatitude(12.9784);
        expired.setLongitude(77.6408);
        expired.setExpiryAt(LocalDateTime.now().minusMinutes(10));
        expired.setDonor(donor);

        when(foodDonationRepository.findByStatusOrderByCreatedAtDesc("AVAILABLE"))
                .thenReturn(List.of(nearbyValid, farAway, expired));

        List<FoodDonation> result = service.getNearbyAvailableDonations(
                12.9784, 77.6408, 10.0, null, "EXPIRING_SOON");

        assertEquals(1, result.size());
        assertEquals("Veg Biryani", result.get(0).getFoodName());
    }

    @Test
    void donationServiceSavesLocationAndSendsNotification() {
        FoodDonationService service =
                new FoodDonationService(foodDonationRepository, notificationService);

        User donor = new User();
        donor.setId(2L);
        donor.setFullName("Donor A");
        donor.setRole(UserRole.DONOR);

        FoodDonationRequest req = new FoodDonationRequest();
        req.setFoodName("Fruit Basket");
        req.setCategory("Fruits");
        req.setQuantity(8.0);
        req.setUnit("kg");
        req.setPreparedAt(LocalDateTime.now().minusHours(1));
        req.setExpiryAt(LocalDateTime.now().plusHours(8));
        req.setPickupAddress("100ft Rd, Indiranagar");
        req.setCity("Bengaluru");
        req.setLocality("Indiranagar");
        req.setLatitude(12.9784);
        req.setLongitude(77.6408);

        when(foodDonationRepository.save(any(FoodDonation.class))).thenAnswer(inv -> {
            FoodDonation d = inv.getArgument(0);
            d.setId(99L);
            return d;
        });

        FoodDonation saved = service.createDonation(req, donor);
        assertEquals(12.9784, saved.getLatitude());
        assertEquals("Bengaluru", saved.getCity());
        assertEquals(8.0, saved.getInitialQuantity());
        verify(notificationRepository, times(1)).save(any(Notification.class));
    }

    @Test
    void foodRequestServiceApprovesDeductsQuantityAndNotifiesReceiver() {
        FoodRequestService requestService = new FoodRequestService(
                foodRequestRepository, foodDonationRepository, notificationService);

        User donor = new User();
        donor.setId(1L);
        donor.setFullName("Chef Donor");
        donor.setRole(UserRole.DONOR);

        User receiver = new User();
        receiver.setId(2L);
        receiver.setFullName("Hope NGO");
        receiver.setRole(UserRole.NGO);

        FoodDonation donation = new FoodDonation();
        donation.setId(50L);
        donation.setFoodName("Meals Pack");
        donation.setQuantity(10.0);
        donation.setUnit("PLATES");
        donation.setPickupAddress("Main St");
        donation.setStatus("AVAILABLE");
        donation.setExpiryAt(LocalDateTime.now().plusHours(3));
        donation.setDonor(donor);

        FoodRequest foodReq = new FoodRequest();
        foodReq.setDonation(donation);
        foodReq.setReceiver(receiver);
        foodReq.setRequestedQuantity(4.0);
        foodReq.setStatus("PENDING");

        when(foodRequestRepository.findById(100L)).thenReturn(Optional.of(foodReq));
        when(foodRequestRepository.save(any(FoodRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(foodDonationRepository.save(any(FoodDonation.class))).thenAnswer(inv -> inv.getArgument(0));

        FoodRequest approved = requestService.approveRequest(100L, 1L);
        assertEquals("APPROVED", approved.getStatus());
        assertEquals(6.0, donation.getQuantity());
        verify(notificationRepository, times(1)).save(any(Notification.class));
    }

    @Test
    void notificationServiceGeneratesExpiryWarningsOnce() {
        User donor = new User();
        donor.setId(7L);
        donor.setFullName("Donor Seven");
        donor.setRole(UserRole.DONOR);

        FoodDonation urgent = new FoodDonation();
        urgent.setId(77L);
        urgent.setFoodName("Hot Soup");
        urgent.setQuantity(5.0);
        urgent.setUnit("LITRES");
        urgent.setPickupAddress("Sector 4");
        urgent.setStatus("AVAILABLE");
        urgent.setExpiryAt(LocalDateTime.now().plusMinutes(45));
        urgent.setDonor(donor);

        when(foodDonationRepository.findByStatusOrderByCreatedAtDesc("AVAILABLE"))
                .thenReturn(List.of(urgent));
        when(notificationRepository.existsByUserIdAndRelatedDonationIdAndType(
                eq(7L), eq(77L), eq("EXPIRY_WARNING")))
                .thenReturn(false);

        notificationService.generateExpiryWarningsForUser(donor);
        verify(notificationRepository, times(1)).save(any(Notification.class));
    }

    @Test
    void qrVerificationRejectsReuseAndUnauthorizedDonationHistory() {
        QrVerificationService qrService = new QrVerificationService(
                qrVerificationRepository,
                foodDonationRepository,
                foodRequestRepository,
                foodAllocationRepository,
                notificationService);

        User donor = new User();
        donor.setId(10L);
        donor.setFullName("Donor X");
        donor.setRole(UserRole.DONOR);

        User ngo = new User();
        ngo.setId(20L);
        ngo.setFullName("Hope NGO");
        ngo.setRole(UserRole.NGO);

        User stranger = new User();
        stranger.setId(30L);
        stranger.setFullName("Random User");
        stranger.setRole(UserRole.RECEIVER);

        FoodDonation donation = new FoodDonation();
        donation.setId(55L);
        donation.setFoodName("Veg Rice");
        donation.setQuantity(0.0);
        donation.setUnit("KG");
        donation.setDonor(donor);

        QrVerification qr = new QrVerification();
        qr.setToken("FB-TEST1234");
        qr.setDonation(donation);
        qr.setStage("PICKUP");
        qr.setStatus("ACTIVE");
        qr.setExpiresAt(LocalDateTime.now().plusHours(2));

        when(qrVerificationRepository.findByToken("FB-TEST1234")).thenReturn(Optional.of(qr));
        when(qrVerificationRepository.save(any(QrVerification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(foodDonationRepository.save(any(FoodDonation.class))).thenAnswer(inv -> inv.getArgument(0));

        QrVerification verified = qrService.verifyToken("FB-TEST1234", "Picked up", ngo);
        assertEquals("USED", verified.getStatus());
        assertEquals("COLLECTED", donation.getStatus());

        assertThrows(IllegalArgumentException.class,
                () -> qrService.verifyToken("FB-TEST1234", "Reuse attempt", ngo));

        when(foodDonationRepository.findById(55L)).thenReturn(Optional.of(donation));
        when(foodAllocationRepository.findByDonationIdOrderByAllocatedAtDesc(55L)).thenReturn(List.of());
        when(foodRequestRepository.findByDonationId(55L)).thenReturn(List.of());

        assertThrows(SecurityException.class,
                () -> qrService.getHistoryForDonationAuthorized(55L, stranger));
    }

    @Test
    void aiPredictionDistinguishesBaselineFromHistoricalData() {
        AiPredictionService aiService = new AiPredictionService(
                foodDonationRepository,
                foodRequestRepository,
                foodAllocationRepository,
                userRepository);

        when(foodDonationRepository.findByDonorIdOrderByCreatedAtDesc(1L)).thenReturn(List.of());

        Map<String, Object> baseline = aiService.predictSurplus(1L);
        assertEquals("BASELINE_ESTIMATE", baseline.get("dataSource"));
        assertTrue(String.valueOf(baseline.get("safetyDisclaimer")).contains("does not inspect or certify"));
    }

    @Test
    void completeRequestAcceptsCollectedAfterQrPickupAndSchedulerExpiresStaleItems() {
        FoodRequestService requestService = new FoodRequestService(
                foodRequestRepository, foodDonationRepository, notificationService);

        User donor = new User();
        donor.setId(1L);
        donor.setFullName("Donor A");
        donor.setRole(UserRole.DONOR);

        User receiver = new User();
        receiver.setId(2L);
        receiver.setFullName("Receiver B");
        receiver.setRole(UserRole.RECEIVER);

        User volunteer = new User();
        volunteer.setId(3L);
        volunteer.setFullName("Volunteer C");
        volunteer.setRole(UserRole.VOLUNTEER);

        FoodDonation donation = new FoodDonation();
        donation.setId(88L);
        donation.setFoodName("Packed Meals");
        donation.setQuantity(0.0);
        donation.setInitialQuantity(10.0);
        donation.setUnit("PACKETS");
        donation.setDonor(donor);

        FoodRequest collectedReq = new FoodRequest();
        collectedReq.setDonation(donation);
        collectedReq.setReceiver(receiver);
        collectedReq.setRequestedQuantity(10.0);
        collectedReq.setStatus("COLLECTED");

        when(foodRequestRepository.findById(501L)).thenReturn(Optional.of(collectedReq));
        when(foodRequestRepository.save(any(FoodRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(foodDonationRepository.save(any(FoodDonation.class))).thenAnswer(inv -> inv.getArgument(0));

        FoodRequest completed = requestService.completeRequest(501L, volunteer);
        assertEquals("COMPLETED", completed.getStatus());
        assertEquals("COMPLETED", donation.getStatus());

        // Scheduler expires stale AVAILABLE donations and ACTIVE QR tokens
        FoodDonation stale = new FoodDonation();
        stale.setId(90L);
        stale.setFoodName("Stale Bread");
        stale.setStatus("AVAILABLE");
        stale.setExpiryAt(LocalDateTime.now().minusMinutes(5));
        stale.setDonor(donor);

        QrVerification staleQr = new QrVerification();
        staleQr.setToken("FB-OLD");
        staleQr.setStatus("ACTIVE");
        staleQr.setExpiresAt(LocalDateTime.now().minusMinutes(5));

        when(foodDonationRepository.findByStatusAndExpiryAtBefore(eq("AVAILABLE"), any(LocalDateTime.class)))
                .thenReturn(List.of(stale));
        when(qrVerificationRepository.findByStatusAndExpiresAtBefore(eq("ACTIVE"), any(LocalDateTime.class)))
                .thenReturn(List.of(staleQr));

        DonationLifecycleScheduler scheduler = new DonationLifecycleScheduler(
                foodDonationRepository, qrVerificationRepository, notificationService);
        scheduler.sweepExpiredListingsAndTokens();

        assertEquals("EXPIRED", stale.getStatus());
        assertEquals("EXPIRED", staleQr.getStatus());
    }

    @Test
    void phoneNotificationSendsOnAvailableFoodAndRequestAcceptReject() {
        PhoneNotificationService phoneService = new PhoneNotificationService(smsNotificationLogRepository);
        ReflectionTestUtils.setField(phoneService, "smsEnabled", true);
        ReflectionTestUtils.setField(phoneService, "provider", "LOG");
        ReflectionTestUtils.setField(notificationService, "phoneNotificationService", phoneService);

        when(smsNotificationLogRepository.save(any(SmsNotificationLog.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        User donor = new User();
        donor.setId(1L);
        donor.setFullName("Donor A");
        donor.setRole(UserRole.DONOR);

        User receiver = new User();
        receiver.setId(2L);
        receiver.setFullName("Receiver Phone");
        receiver.setPhone("9876543210");
        receiver.setRole(UserRole.RECEIVER);
        receiver.setCity("Bengaluru");

        // 1. Available food triggers SMS to nearby receiver phone
        FoodDonation donation = new FoodDonation();
        donation.setId(101L);
        donation.setFoodName("Fresh Idli");
        donation.setQuantity(12.0);
        donation.setInitialQuantity(12.0);
        donation.setUnit("PLATES");
        donation.setPickupAddress("Indiranagar");
        donation.setCity("Bengaluru");
        donation.setStatus("AVAILABLE");
        donation.setExpiryAt(LocalDateTime.now().plusHours(4));
        donation.setDonor(donor);

        when(userRepository.findByRoleInAndEnabledTrue(anyList())).thenReturn(List.of(receiver));
        notificationService.broadcastNewDonationToNearbyUsers(donation);

        // 2. Request accept & reject trigger SMS to receiver phone
        FoodRequestService requestService = new FoodRequestService(
                foodRequestRepository, foodDonationRepository, notificationService);

        FoodRequest pendingAccept = new FoodRequest();
        pendingAccept.setDonation(donation);
        pendingAccept.setReceiver(receiver);
        pendingAccept.setRequestedQuantity(4.0);
        pendingAccept.setStatus("PENDING");

        FoodRequest pendingReject = new FoodRequest();
        pendingReject.setDonation(donation);
        pendingReject.setReceiver(receiver);
        pendingReject.setRequestedQuantity(2.0);
        pendingReject.setStatus("PENDING");

        when(foodRequestRepository.findById(201L)).thenReturn(Optional.of(pendingAccept));
        when(foodRequestRepository.findById(202L)).thenReturn(Optional.of(pendingReject));
        when(foodRequestRepository.save(any(FoodRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(foodDonationRepository.save(any(FoodDonation.class))).thenAnswer(inv -> inv.getArgument(0));

        requestService.approveRequest(201L, 1L);
        requestService.rejectRequest(202L, 1L);

        verify(smsNotificationLogRepository, times(3)).save(argThat(logEntry ->
                "+919876543210".equals(logEntry.getPhoneNumber())
                        && "DELIVERED_SIMULATED".equals(logEntry.getDeliveryStatus())
        ));
    }
}
