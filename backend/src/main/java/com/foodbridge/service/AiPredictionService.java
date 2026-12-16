package com.foodbridge.service;

import com.foodbridge.entity.*;
import com.foodbridge.repository.*;
import com.foodbridge.util.GeoUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AiPredictionService {

    private static final String SAFETY_DISCLAIMER =
            "AI predictions are statistical forecasts based on historical donations and requests. "
            + "AI does not inspect or certify physical food safety or freshness.";

    private final FoodDonationRepository donationRepository;
    private final FoodRequestRepository requestRepository;
    private final FoodAllocationRepository allocationRepository;
    private final UserRepository userRepository;

    public AiPredictionService(
            FoodDonationRepository donationRepository,
            FoodRequestRepository requestRepository,
            FoodAllocationRepository allocationRepository,
            UserRepository userRepository) {
        this.donationRepository = donationRepository;
        this.requestRepository = requestRepository;
        this.allocationRepository = allocationRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> predictSurplus(Long donorId) {
        List<FoodDonation> source = donorId != null
                ? donationRepository.findByDonorIdOrderByCreatedAtDesc(donorId)
                : donationRepository.findAll();

        boolean hasEnoughHistory = source.size() >= 3;
        String dataSource = hasEnoughHistory ? "HISTORICAL_DATA" : "BASELINE_ESTIMATE";

        Map<String, Double> qtyByCategory = new LinkedHashMap<>();
        double totalQty = 0.0;
        for (FoodDonation d : source) {
            double q = d.getInitialQuantity() != null
                    ? d.getInitialQuantity()
                    : (d.getQuantity() != null ? d.getQuantity() : 0.0);
            totalQty += q;
            String cat = d.getCategory() != null ? d.getCategory() : "COOKED FOOD";
            qtyByCategory.merge(cat, q, Double::sum);
        }

        double avgPerDonation = source.isEmpty() ? 12.0 : totalQty / source.size();
        double predictedWeeklySurplus = hasEnoughHistory
                ? Math.round(avgPerDonation * Math.max(2, Math.min(7, source.size())) * 1.12 * 10.0) / 10.0
                : 35.0;

        List<Map<String, Object>> categoryForecast = new ArrayList<>();
        if (qtyByCategory.isEmpty()) {
            categoryForecast.add(Map.of("category", "COOKED FOOD", "predictedQty", 18.0, "confidence", "Baseline"));
            categoryForecast.add(Map.of("category", "FRUITS", "predictedQty", 9.5, "confidence", "Baseline"));
            categoryForecast.add(Map.of("category", "BAKERY", "predictedQty", 7.5, "confidence", "Baseline"));
        } else {
            qtyByCategory.entrySet().stream()
                    .sorted(Map.Entry.<String, Double>comparingByValue().reversed())
                    .limit(4)
                    .forEach(entry -> categoryForecast.add(Map.of(
                            "category", entry.getKey(),
                            "predictedQty", Math.round(entry.getValue() * 1.1 * 10.0) / 10.0,
                            "confidence", hasEnoughHistory ? "Historical Trend" : "Early Sample"
                    )));
        }

        String peakWindow = "6:00 PM – 9:30 PM (Evening surplus peak)";
        if (source.stream().anyMatch(d -> d.getPreparedAt() != null && d.getPreparedAt().getHour() < 14)) {
            peakWindow = "1:30 PM – 4:00 PM & 7:30 PM – 9:30 PM";
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("dataSource", dataSource);
        result.put("sampleSize", source.size());
        result.put("predictedWeeklySurplusKg", predictedWeeklySurplus);
        result.put("averageDonationUnits", Math.round(avgPerDonation * 10.0) / 10.0);
        result.put("peakSurplusWindow", peakWindow);
        result.put("categoryForecast", categoryForecast);
        result.put("safetyDisclaimer", SAFETY_DISCLAIMER);
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> predictDemand() {
        List<FoodRequest> requests = requestRepository.findAll();
        List<FoodAllocation> allocations = allocationRepository.findAll();

        int totalRecords = requests.size() + allocations.size();
        boolean hasHistory = totalRecords >= 3;
        String dataSource = hasHistory ? "HISTORICAL_DATA" : "BASELINE_ESTIMATE";

        Map<String, Double> demandByCategory = new LinkedHashMap<>();
        Map<String, Long> demandByCity = new LinkedHashMap<>();

        for (FoodRequest r : requests) {
            String cat = r.getDonation().getCategory() != null ? r.getDonation().getCategory() : "COOKED FOOD";
            double q = r.getRequestedQuantity() != null ? r.getRequestedQuantity() : 0.0;
            demandByCategory.merge(cat, q, Double::sum);
            String city = r.getDonation().getCity() != null ? r.getDonation().getCity() : "Local Hub";
            demandByCity.merge(city, 1L, Long::sum);
        }
        for (FoodAllocation a : allocations) {
            String cat = a.getDonation().getCategory() != null ? a.getDonation().getCategory() : "COOKED FOOD";
            double q = a.getAllocatedQuantity() != null ? a.getAllocatedQuantity() : 0.0;
            demandByCategory.merge(cat, q, Double::sum);
            String city = a.getDonation().getCity() != null ? a.getDonation().getCity() : "Local Hub";
            demandByCity.merge(city, 1L, Long::sum);
        }

        List<Map<String, Object>> topCategories = new ArrayList<>();
        if (demandByCategory.isEmpty()) {
            topCategories.add(Map.of("category", "COOKED FOOD", "expectedDemand", 45.0));
            topCategories.add(Map.of("category", "GROCERIES", "expectedDemand", 28.0));
        } else {
            demandByCategory.entrySet().stream()
                    .sorted(Map.Entry.<String, Double>comparingByValue().reversed())
                    .limit(4)
                    .forEach(e -> topCategories.add(Map.of(
                            "category", e.getKey(),
                            "expectedDemand", Math.round(e.getValue() * 1.15 * 10.0) / 10.0
                    )));
        }

        String hotspotCity = demandByCity.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse("Primary Metro Zone");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("dataSource", dataSource);
        result.put("sampleSize", totalRecords);
        result.put("topDemandCategories", topCategories);
        result.put("highDemandZone", hotspotCity);
        result.put("safetyDisclaimer", SAFETY_DISCLAIMER);
        return result;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> matchNgosForDonation(Long donationId) {
        FoodDonation donation = donationRepository.findById(donationId)
                .orElseThrow(() -> new RuntimeException("Donation not found"));

        List<User> ngos = userRepository.findByRole(UserRole.NGO);
        LocalDateTime now = LocalDateTime.now();
        long hoursLeft = donation.getExpiryAt() != null
                ? Math.max(0, Duration.between(now, donation.getExpiryAt()).toHours())
                : 12;
        double urgencyBoost = hoursLeft <= 3 ? 25.0 : (hoursLeft <= 8 ? 15.0 : 8.0);

        List<Map<String, Object>> matches = new ArrayList<>();
        for (User ngo : ngos) {
            if (!ngo.isEnabled()) continue;
            Double dist = GeoUtils.calculateDistanceKm(
                    ngo.getLatitude(), ngo.getLongitude(),
                    donation.getLatitude(), donation.getLongitude());
            double radius = ngo.getServiceRadiusKm() != null ? ngo.getServiceRadiusKm() : 10.0;
            int capacity = ngo.getVolunteerCapacity() != null ? ngo.getVolunteerCapacity() : 5;

            double distanceScore = dist == null
                    ? 22.0
                    : Math.max(0.0, 45.0 * (1.0 - Math.min(dist, radius * 2) / (radius * 2)));
            double capacityScore = Math.min(25.0, capacity * 2.5);
            double verifiedBonus = ngo.isVerified() ? 10.0 : 0.0;
            double totalScore = Math.min(99.0, Math.round((distanceScore + capacityScore + urgencyBoost + verifiedBonus) * 10.0) / 10.0);

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ngoId", ngo.getId());
            m.put("ngoName", ngo.getOrganizationName() != null ? ngo.getOrganizationName() : ngo.getFullName());
            m.put("verified", ngo.isVerified());
            m.put("city", ngo.getCity());
            m.put("locality", ngo.getLocality());
            m.put("distanceKm", dist);
            m.put("serviceRadiusKm", radius);
            m.put("volunteerCapacity", capacity);
            m.put("matchScore", totalScore);
            matches.add(m);
        }

        matches.sort((a, b) -> Double.compare(
                ((Number) b.get("matchScore")).doubleValue(),
                ((Number) a.get("matchScore")).doubleValue()));
        return matches;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getPriorityQueue() {
        LocalDateTime now = LocalDateTime.now();
        return donationRepository.findByStatusOrderByCreatedAtDesc("AVAILABLE").stream()
                .filter(d -> d.getExpiryAt() != null && d.getExpiryAt().isAfter(now))
                .map(d -> {
                    long minsLeft = Math.max(1, Duration.between(now, d.getExpiryAt()).toMinutes());
                    double qty = d.getQuantity() != null ? d.getQuantity() : 0.0;
                    double urgencyScore = Math.min(75.0, 1800.0 / Math.max(20.0, minsLeft));
                    double volumeScore = Math.min(25.0, qty * 1.2);
                    double priorityScore = Math.min(100.0, Math.round((urgencyScore + volumeScore) * 10.0) / 10.0);

                    String priorityBand = minsLeft <= 90 ? "CRITICAL" : (minsLeft <= 360 ? "HIGH" : "STANDARD");

                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("donationId", d.getId());
                    m.put("foodName", d.getFoodName());
                    m.put("category", d.getCategory());
                    m.put("quantity", d.getQuantity());
                    m.put("unit", d.getUnit());
                    m.put("minutesRemaining", minsLeft);
                    m.put("priorityScore", priorityScore);
                    m.put("priorityBand", priorityBand);
                    m.put("city", d.getCity());
                    return m;
                })
                .sorted((a, b) -> Double.compare(
                        ((Number) b.get("priorityScore")).doubleValue(),
                        ((Number) a.get("priorityScore")).doubleValue()))
                .collect(Collectors.toList());
    }
}
