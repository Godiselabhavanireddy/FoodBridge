package com.foodbridge.repository;

import com.foodbridge.entity.VolunteerMember;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface VolunteerMemberRepository extends JpaRepository<VolunteerMember, Long> {

    List<VolunteerMember> findByNgoIdOrderByCreatedAtDesc(Long ngoId);

    long countByNgoIdAndAvailableTrue(Long ngoId);
}
