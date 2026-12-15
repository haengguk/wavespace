package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.RecentReviewSubjectResponseDto;
import io.github.haengguk.wavespace.services.RecentReviewSubjectService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class RecentReviewSubjectController {

    private final RecentReviewSubjectService recentReviewSubjectService;

    public RecentReviewSubjectController(RecentReviewSubjectService recentReviewSubjectService) {
        this.recentReviewSubjectService = recentReviewSubjectService;
    }

    @GetMapping("/api/reviews/recent-subjects")
    public List<RecentReviewSubjectResponseDto> getRecentSubjects(
            @RequestParam("type") String type,
            @RequestParam(value = "size", defaultValue = "12") int size) {
        return recentReviewSubjectService.getRecentSubjects(type, size);
    }
}
