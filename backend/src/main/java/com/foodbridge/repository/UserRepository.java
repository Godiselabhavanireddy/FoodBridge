package com.foodbridge.repository;

import com.foodbridge.entity.User;
import com.foodbridge.entity.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    List<User> findByRole(UserRole role);

    List<User> findByRoleInAndEnabledTrue(List<UserRole> roles);

    List<User> findByRoleAndVerifiedFalse(UserRole role);

    List<User> findByReportedTrue();

    long countByRole(UserRole role);

    boolean existsByRole(UserRole role);
}
