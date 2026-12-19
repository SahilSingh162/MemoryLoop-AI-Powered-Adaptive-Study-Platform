package com.memoryloop;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootApplication
public class MemoryLoopApplication {

    public static void main(String[] args) {
        SpringApplication.run(MemoryLoopApplication.class, args);
    }

    @Bean
    CommandLineRunner checkDatabase(JdbcTemplate jdbcTemplate) {
        return args -> {

            String database = jdbcTemplate.queryForObject(
                "SELECT current_database()",
                String.class
            );

            System.out.println("Connected to database: " + database);
        };
    }
}