package com.etstoeic;

import com.etstoeic.controller.ConfigHealthController;
import com.etstoeic.service.MaintenanceScheduler;
import com.etstoeic.service.MediaStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class Wave4OpsTest {

    @Test
    void applicationEnablesSchedulingAndMaintenanceUsesVietnamZone() throws Exception {
        assertNotNull(EtsToeicApplication.class.getAnnotation(EnableScheduling.class),
                "EtsToeicApplication must have @EnableScheduling");
        Method m = MaintenanceScheduler.class.getMethod("cleanupStaleRecords");
        Scheduled sched = m.getAnnotation(Scheduled.class);
        assertNotNull(sched);
        assertEquals("Asia/Ho_Chi_Minh", sched.zone());
    }

    @Test
    void prodConfigDisablesDoubleCompressionAndSwagger() throws Exception {
        Path prodYml = Path.of("src/main/resources/application-prod.yml");
        assertTrue(Files.exists(prodYml), "application-prod.yml must exist");
        String content = Files.readString(prodYml);
        assertTrue(content.contains("SERVER_COMPRESSION_ENABLED:false"));
        assertTrue(content.contains("SWAGGER_ENABLED:false"));
    }

    @Test
    void healthEndpointProbesDatabaseAndReturns503OnFailure() {
        MediaStorageService media = new MediaStorageService("../data/media", "", "", "", "", "");

        JdbcTemplate healthyJdbc = new JdbcTemplate() {
            @Override
            public <T> T queryForObject(String sql, Class<T> requiredType) {
                assertEquals("SELECT 1", sql);
                return requiredType.cast(1);
            }
        };
        ConfigHealthController okCtrl = new ConfigHealthController(null, media, healthyJdbc);
        ResponseEntity<?> okRes = okCtrl.health();
        assertEquals(200, okRes.getStatusCode().value());

        JdbcTemplate failingJdbc = new JdbcTemplate() {
            @Override
            public <T> T queryForObject(String sql, Class<T> requiredType) {
                throw new RuntimeException("DB unreachable");
            }
        };
        ConfigHealthController failCtrl = new ConfigHealthController(null, media, failingJdbc);
        ResponseEntity<?> failRes = failCtrl.health();
        assertEquals(503, failRes.getStatusCode().value());
    }
}
