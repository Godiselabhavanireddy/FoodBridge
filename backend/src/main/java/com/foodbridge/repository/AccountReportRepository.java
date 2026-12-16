package com.foodbridge.repository;

import com.foodbridge.entity.AccountReport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AccountReportRepository extends JpaRepository<AccountReport, Long> {

    List<AccountReport> findAllByOrderByCreatedAtDesc();

    List<AccountReport> findByStatusOrderByCreatedAtDesc(String status);

    long countByReportedUserIdAndStatus(Long reportedUserId, String status);
}
