package com.foodbridge;

import com.foodbridge.entity.SmsNotificationLog;
import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import com.foodbridge.service.PhoneNotificationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class FoodbridgeApplicationTests {

	@Autowired
	private PhoneNotificationService phoneNotificationService;

	@Test
	void contextLoads() {
	}

	@Test
	@Transactional
	void smsNotificationPersistsCleanlyToMysqlSchema() {
		User receiver = new User();
		receiver.setId(999L);
		receiver.setFullName("Test Receiver");
		receiver.setPhone("9876543210");
		receiver.setRole(UserRole.RECEIVER);
		receiver.setEnabled(true);
		receiver.setNotificationsEnabled(true);

		SmsNotificationLog saved = phoneNotificationService.sendToUserPhone(
				receiver,
				"FOOD_AVAILABLE",
				"Test MySQL schema compatibility alert",
				1L,
				null);

		assertNotNull(saved);
		assertNotNull(saved.getId());
		assertEquals("DELIVERED_SIMULATED", saved.getStatus());
		assertEquals("DELIVERED_SIMULATED", saved.getDeliveryStatus());
		assertNotNull(saved.getSentAt());
		assertNotNull(saved.getCreatedAt());
	}
}
