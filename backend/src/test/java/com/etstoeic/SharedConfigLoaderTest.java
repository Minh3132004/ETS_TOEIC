package com.etstoeic;

import com.etstoeic.config.SharedConfigLoader;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SharedConfigLoaderTest {

    @Test
    void loadsSharedToeicScoringAndConvertsBoundsAccurately() throws Exception {
        SharedConfigLoader loader = new SharedConfigLoader(new ObjectMapper(), "../shared/config");
        loader.load();

        assertThat(loader.convertListeningScore(0)).isEqualTo(5);
        assertThat(loader.convertListeningScore(100)).isEqualTo(495);
        assertThat(loader.convertReadingScore(0)).isEqualTo(5);
        assertThat(loader.convertReadingScore(100)).isEqualTo(495);
        assertThat(loader.convertListeningScore(50)).isBetween(200, 260);
        assertThat(loader.convertReadingScore(50)).isBetween(180, 240);
        assertThat(loader.getAllSharedConfig()).containsKeys("scoring", "constants", "tokens");
    }
}
