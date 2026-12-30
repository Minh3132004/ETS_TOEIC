package com.etstoeic.repository;

import com.etstoeic.entity.TestCollection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TestCollectionRepository extends JpaRepository<TestCollection, Long> {
    List<TestCollection> findAllByOrderByYearDesc();
    Optional<TestCollection> findByYear(Integer year);
}
