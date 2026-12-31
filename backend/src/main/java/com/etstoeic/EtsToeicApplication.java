package com.etstoeic;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class EtsToeicApplication {
    public static void main(String[] args) {
        SpringApplication.run(EtsToeicApplication.class, args);
    }
}
