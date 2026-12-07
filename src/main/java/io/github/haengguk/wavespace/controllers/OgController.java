package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.OgPreviewResponseDto;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.services.OgPreviewService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/og")
public class OgController {

    // 서버 캐시(10분)와 같은 길이. 에지 함수가 응답을 그대로 재사용해도 변경 반영 지연이 같음
    static final String CACHE_CONTROL = "public, max-age=600";

    private final OgPreviewService ogPreviewService;
    private final ClientIpResolver clientIpResolver;

    public OgController(OgPreviewService ogPreviewService, ClientIpResolver clientIpResolver) {
        this.ogPreviewService = ogPreviewService;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping("/{kind}/{id}")
    public ResponseEntity<OgPreviewResponseDto> getPreview(
            @PathVariable("kind") String kind,
            @PathVariable("id") String id,
            HttpServletRequest request) {
        OgPreviewResponseDto preview = ogPreviewService.preview(kind, id, clientIpResolver.resolve(request));
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, CACHE_CONTROL).body(preview);
    }
}
