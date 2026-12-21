package com.example.tour.common.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PingController {

    /** Cho cron-job.org gọi định kỳ để Render không ngủ. Nằm dưới /api/public nên không cần token */
    @GetMapping("/api/public/ping")
    public String ping() {
        return "ok";
    }
}