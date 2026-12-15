package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.DigFeedbackRequestDto;
import io.github.haengguk.wavespace.dto.DigFeedbackResponseDto;
import io.github.haengguk.wavespace.dto.DigSavedSongDto;
import io.github.haengguk.wavespace.dto.DigSessionResponseDto;
import io.github.haengguk.wavespace.dto.WeeklyDigResponseDto;
import io.github.haengguk.wavespace.dto.WeeklyDigSummaryDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.DigFamiliarity;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.DigFeedbackService;
import io.github.haengguk.wavespace.services.DigSessionService;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 판단 저장이 로그인 기준이라 세션·담은 곡 조회도 로그인 필요(기존 anyRequest().authenticated()).
// 이메일 인증 전 계정은 조회만 되고 판단 저장·되돌리기·주간 디깅 생성은 EmailVerificationGateFilter가 403
@RestController
@RequestMapping("/api/dig")
public class DigController {

    private static final String DEFAULT_SIZE = "" + DigSessionService.DEFAULT_SIZE;
    private static final String DEFAULT_SAVED_PAGE_SIZE = "24";
    private static final Pattern ARTIST_SEED = Pattern.compile("artist:([1-9][0-9]{0,17})");

    private final DigSessionService digSessionService;
    private final DigFeedbackService digFeedbackService;
    private final WeeklyDigService weeklyDigService;

    public DigController(DigSessionService digSessionService, DigFeedbackService digFeedbackService,
            WeeklyDigService weeklyDigService) {
        this.digSessionService = digSessionService;
        this.digFeedbackService = digFeedbackService;
        this.weeklyDigService = weeklyDigService;
    }

    // 우선순위는 seed > 직접 고르기 > 내 취향. genre·familiarity 중 하나라도 있으면 직접 고르기이고 빠진 값은 장르 전체·NEW
    @GetMapping("/session")
    public ResponseEntity<DigSessionResponseDto> getSession(
            @RequestParam(value = "seed", required = false) String seed,
            @RequestParam(value = "genre", required = false) String genre,
            @RequestParam(value = "familiarity", required = false) String familiarity,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        if (size < 1 || size > DigSessionService.MAX_SIZE) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "size는 1부터 " + DigSessionService.MAX_SIZE + " 사이여야 합니다.");
        }
        if (seed == null && (StringUtils.hasText(genre) || StringUtils.hasText(familiarity))) {
            PreferredGenre pickedGenre = !StringUtils.hasText(genre) ? null : PreferredGenre.findByCode(genre)
                    .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "알 수 없는 장르입니다."));
            DigFamiliarity pickedFamiliarity = !StringUtils.hasText(familiarity) ? DigFamiliarity.NEW
                    : DigFamiliarity.findByCode(familiarity).orElseThrow(() -> new BusinessException(
                            ErrorCode.BAD_REQUEST, "familiarity는 FAMILIAR 또는 NEW여야 합니다."));
            return ResponseEntity.ok(
                    digSessionService.getPickSession(authUser.id(), pickedGenre, pickedFamiliarity, size));
        }
        if (seed == null) {
            return ResponseEntity.ok(digSessionService.getTasteSession(authUser.id(), size));
        }
        Matcher matcher = ARTIST_SEED.matcher(seed);
        if (!matcher.matches()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "seed는 artist:{아티스트 ID} 형식이어야 합니다.");
        }
        return ResponseEntity.ok(digSessionService.getSeedSession(authUser.id(), Long.valueOf(matcher.group(1)), size));
    }

    // 이번 주 묶음이 없으면 만들고 있으면 그대로 두는 멱등 요청. 응답은 현재 묶음과 같고, 후보가 모자라면 만들지 않고 NONE
    @PostMapping("/weekly")
    public ResponseEntity<WeeklyDigResponseDto> openWeekly(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(weeklyDigService.open(authUser.id()));
    }

    // 묶음이 없으면 NONE이고 화면이 POST로 만듦
    @GetMapping("/weekly/current")
    public ResponseEntity<WeeklyDigResponseDto> getWeekly(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(weeklyDigService.getCurrent(authUser.id()));
    }

    // 홈 사이드바용. 외부 호출 없이 DB만 읽음
    @GetMapping("/weekly/summary")
    public ResponseEntity<WeeklyDigSummaryDto> getWeeklySummary(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(weeklyDigService.getSummary(authUser.id()));
    }

    // 홈 머리용 멱등 요청. 요약이 NONE일 때 화면이 한 번 부름. 묶음이 없으면 만들고(외부 호출 없음) 요약을 돌려주며,
    // 후보가 모자라면 만들지 않고 NONE
    @PostMapping("/weekly/prepare")
    public ResponseEntity<WeeklyDigSummaryDto> prepareWeeklySummary(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(weeklyDigService.prepareSummary(authUser.id()));
    }

    @GetMapping("/saved")
    public ResponseEntity<Page<DigSavedSongDto>> getSaved(
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = DEFAULT_SAVED_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(digFeedbackService.getSaved(authUser.id(), page, size));
    }

    @PutMapping("/feedback/{itunesTrackId}")
    public ResponseEntity<DigFeedbackResponseDto> saveFeedback(@PathVariable("itunesTrackId") Long itunesTrackId,
            @Valid @RequestBody DigFeedbackRequestDto request, @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(digFeedbackService.save(authUser.id(), itunesTrackId, request));
    }

    @DeleteMapping("/feedback/{itunesTrackId}")
    public ResponseEntity<Void> undoFeedback(@PathVariable("itunesTrackId") Long itunesTrackId,
            @AuthenticationPrincipal AuthUser authUser) {
        digFeedbackService.undo(authUser.id(), itunesTrackId);
        return ResponseEntity.noContent().build();
    }
}
