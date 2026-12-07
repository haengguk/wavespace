package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ReportRequestDto;
import io.github.haengguk.wavespace.dto.ReportResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Report;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.repositories.MusicListCommentRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReportRepository;
import io.github.haengguk.wavespace.repositories.ReviewCommentRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {

    private static final String DUPLICATE_MESSAGE = "이미 신고한 콘텐츠입니다.";

    private final ReportRepository reportRepository;
    private final ReviewRepository reviewRepository;
    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final MusicListRepository musicListRepository;
    private final MusicListCommentRepository musicListCommentRepository;
    private final ReviewCommentRepository reviewCommentRepository;
    private final RateLimiter rateLimiter;

    public ReportService(
            ReportRepository reportRepository,
            ReviewRepository reviewRepository,
            PostRepository postRepository,
            PostCommentRepository postCommentRepository,
            MusicListRepository musicListRepository,
            MusicListCommentRepository musicListCommentRepository,
            ReviewCommentRepository reviewCommentRepository,
            RateLimiter rateLimiter) {
        this.reportRepository = reportRepository;
        this.reviewRepository = reviewRepository;
        this.postRepository = postRepository;
        this.postCommentRepository = postCommentRepository;
        this.musicListRepository = musicListRepository;
        this.musicListCommentRepository = musicListCommentRepository;
        this.reviewCommentRepository = reviewCommentRepository;
        this.rateLimiter = rateLimiter;
    }

    @Transactional
    public ReportResponseDto report(ReportRequestDto request, Long reporterId) {
        // 실패한 시도도 함께 세어 대상 존재 여부를 반복 확인하는 용도로 쓰이지 않게 함
        rateLimiter.consume(RateLimitRule.REPORT_USER, String.valueOf(reporterId));
        ReportTargetType targetType = request.targetType();
        Long targetId = request.targetId();
        verifyReportable(targetType, targetId, reporterId);

        if (reportRepository.existsByReporterIdAndTargetTypeAndTargetId(reporterId, targetType, targetId)) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
        }

        Report report = new Report(reporterId, targetType, targetId, request.reason(), normalize(request.details()));
        try {
            return ReportResponseDto.from(reportRepository.saveAndFlush(report));
        } catch (DataIntegrityViolationException e) {
            // 동시에 들어온 중복 신고는 위 확인을 통과하므로 유니크 제약 위반으로 판별한다.
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
        }
    }

    private void verifyReportable(ReportTargetType targetType, Long targetId, Long reporterId) {
        boolean ownContent = switch (targetType) {
            case REVIEW -> reviewRepository.findByIdAndDeletedAtIsNull(targetId)
                    .orElseThrow(this::notFound)
                    .isWrittenBy(reporterId);
            case POST -> postRepository.findByIdAndDeletedAtIsNull(targetId)
                    .orElseThrow(this::notFound)
                    .isWrittenBy(reporterId);
            case POST_COMMENT -> postCommentRepository.findByIdAndDeletedAtIsNull(targetId)
                    .orElseThrow(this::notFound)
                    .isWrittenBy(reporterId);
            // 빈 리스트는 작성자 외에는 존재하지 않는 것과 같게 처리
            case LIST -> musicListRepository.findByIdAndDeletedAtIsNull(targetId)
                    .filter(list -> list.isVisibleTo(reporterId))
                    .orElseThrow(this::notFound)
                    .isWrittenBy(reporterId);
            case LIST_COMMENT -> musicListCommentRepository.findByIdAndDeletedAtIsNull(targetId)
                    .orElseThrow(this::notFound)
                    .isWrittenBy(reporterId);
            // 삭제된 리뷰에 달린 댓글은 화면에서 볼 수 없으므로 존재하지 않는 것과 같게 처리
            case REVIEW_COMMENT -> reviewCommentRepository.findByIdAndDeletedAtIsNull(targetId)
                    .filter(comment -> comment.getReview().getDeletedAt() == null)
                    .orElseThrow(this::notFound)
                    .isWrittenBy(reporterId);
        };
        if (ownContent) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "내가 쓴 콘텐츠는 신고할 수 없습니다.");
        }
    }

    private BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "신고할 콘텐츠를 찾을 수 없습니다.");
    }

    private String normalize(String details) {
        if (details == null) {
            return null;
        }
        String trimmed = details.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
