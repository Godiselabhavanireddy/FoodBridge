package com.foodbridge.repository;

import com.foodbridge.entity.SmsNotificationLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface SmsNotificationLogRepository extends JpaRepository<SmsNotificationLog, Long> {

    List<SmsNotificationLog> findByRecipientUserIdOrderByCreatedAtDesc(Long recipientUserId);

    List<SmsNotificationLog> findTop50ByOrderByCreatedAtDesc();
}
