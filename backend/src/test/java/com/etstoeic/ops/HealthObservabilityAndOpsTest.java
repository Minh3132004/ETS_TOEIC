package com.etstoeic.ops;

import com.etstoeic.EtsToeicApplication;
import com.etstoeic.controller.AdminController;
import com.etstoeic.controller.ConfigHealthController;
import com.etstoeic.dto.AdminDtos;
import com.etstoeic.infrastructure.observability.RequestIdMdcFilter;
import com.etstoeic.infrastructure.scheduler.MaintenanceScheduler;
import com.etstoeic.infrastructure.storage.MediaStorageService;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class HealthObservabilityAndOpsTest {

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
    void prodConfigDisablesDoubleCompressionSwaggerAndEnablesJsonLogging() throws Exception {
        Path prodYml = Path.of("src/main/resources/application-prod.yml");
        assertTrue(Files.exists(prodYml), "application-prod.yml must exist");
        String content = Files.readString(prodYml);
        assertTrue(content.contains("SERVER_COMPRESSION_ENABLED:false"));
        assertTrue(content.contains("SWAGGER_ENABLED:false"));
        assertTrue(content.contains("console: logstash"));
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

    @Test
    void requestIdFilterGeneratesAndSanitizesHeaderAndClearsMdc() throws Exception {
        RequestIdMdcFilter filter = new RequestIdMdcFilter();

        // 1. Valid client request ID is preserved
        MockHttpServletRequest reqValid = new MockHttpServletRequest("GET", "/api/v1/tests");
        reqValid.addHeader(RequestIdMdcFilter.HEADER_NAME, "req-abc_123.45");
        MockHttpServletResponse resValid = new MockHttpServletResponse();
        filter.doFilter(reqValid, resValid, new MockFilterChain());
        assertEquals("req-abc_123.45", resValid.getHeader(RequestIdMdcFilter.HEADER_NAME));
        assertNull(MDC.get(RequestIdMdcFilter.MDC_KEY), "MDC must be cleared after request");

        // 2. Malicious header with newline/spaces is replaced with safe generated ID
        MockHttpServletRequest reqBad = new MockHttpServletRequest("GET", "/api/v1/tests");
        reqBad.addHeader(RequestIdMdcFilter.HEADER_NAME, "bad\r\ninjected");
        MockHttpServletResponse resBad = new MockHttpServletResponse();
        filter.doFilter(reqBad, resBad, new MockFilterChain());
        String generated = resBad.getHeader(RequestIdMdcFilter.HEADER_NAME);
        assertNotNull(generated);
        assertTrue(generated.matches("^[a-f0-9]{12}$"));
        assertNull(MDC.get(RequestIdMdcFilter.MDC_KEY));
    }

    @Test
    void adminUpdateQuestionReturnsDtoNotEntity() throws Exception {
        Method m = AdminController.class.getMethod("updateQuestion", Long.class, AdminDtos.UpdateQuestionRequest.class);
        assertTrue(m.getGenericReturnType().getTypeName().contains("AdminQuestionDto"),
                "AdminController.updateQuestion must expose AdminQuestionDto rather than JPA Question entity");
    }
}
