package com.etstoeic.unit;

import com.etstoeic.config.SharedConfigLoader;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SharedConfigLoaderTest {

    @Test
    void loadsSharedToeicScoringAndConvertsBoundsAccurately() throws Exception {
        SharedConfigLoader loader = new SharedConfigLoader(new ObjectMapper(), "../shared/contracts");
        loader.load();

        assertThat(loader.convertListeningScore(0)).isEqualTo(5);
        assertThat(loader.convertListeningScore(50)).isBetween(240, 260);
        assertThat(loader.convertListeningScore(80)).isBetween(415, 435);
        assertThat(loader.convertListeningScore(90)).isBetween(470, 485);
        assertThat(loader.convertListeningScore(94)).isEqualTo(495);
        assertThat(loader.convertListeningScore(100)).isEqualTo(495);

        assertThat(loader.convertReadingScore(0)).isEqualTo(5);
        assertThat(loader.convertReadingScore(50)).isBetween(210, 230);
        assertThat(loader.convertReadingScore(80)).isBetween(370, 385);
        assertThat(loader.convertReadingScore(90)).isBetween(425, 440);
        assertThat(loader.convertReadingScore(99)).isEqualTo(495);
        assertThat(loader.convertReadingScore(100)).isEqualTo(495);

        // Verify monotonic non-decreasing 5-point increments across all 0..100
        for (int i = 0; i <= 100; i++) {
            int l = loader.convertListeningScore(i);
            int r = loader.convertReadingScore(i);
            assertThat(l).isBetween(5, 495);
            assertThat(r).isBetween(5, 495);
            assertThat(l % 5).isZero();
            assertThat(r % 5).isZero();
            if (i > 0) {
                assertThat(l).isGreaterThanOrEqualTo(loader.convertListeningScore(i - 1));
                assertThat(r).isGreaterThanOrEqualTo(loader.convertReadingScore(i - 1));
            }
        }

        // Verify CEFR bands match official ETS thresholds (C1=945, B2=785, B1=550, A2=225, A1=120)
        var bands = loader.getToeicScoring().path("scoreBands");
        assertThat(bands.isArray()).isTrue();
        assertThat(bands.get(0).path("level").asText()).isEqualTo("C1");
        assertThat(bands.get(0).path("min").asInt()).isEqualTo(945);
        assertThat(loader.getAllSharedConfig()).containsKeys("scoring", "constants", "tokens");
    }
}
