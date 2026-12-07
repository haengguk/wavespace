package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.media.MediaStorage;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.AvatarService;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class AvatarApiIntegrationTests {

    private static final String PASSWORD = "right-password";
    private static final String CACHE_CONTROL = "public, max-age=31536000, immutable";
    // 커밋 뒤 삭제는 별도 스레드에서 실행
    private static final long ASYNC_WAIT_MS = 3000;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private AvatarService avatarService;

    @MockitoBean
    private MediaStorage mediaStorage;

    @Test
    void 올린_사진은_다시_저장한_JPEG로_올라가고_본인과_공개_프로필에_경로가_나온다() throws Exception {
        User user = saveUser();

        String key = uploadAndReadKey(user, png(300, 200));

        assertThat(key).matches("avatars/" + user.getId() + "/[A-Za-z0-9_-]{43}\\.jpg");
        ArgumentCaptor<byte[]> stored = ArgumentCaptor.forClass(byte[].class);
        verify(mediaStorage).put(eq(key), stored.capture(), eq("image/jpeg"), eq(CACHE_CONTROL));
        assertThat(stored.getValue()[0] & 0xFF).isEqualTo(0xFF);
        assertThat(stored.getValue()[1] & 0xFF).isEqualTo(0xD8);
        assertThat(avatarKeyOf(user)).isEqualTo(key);

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarPath").value(key));
        mockMvc.perform(get("/api/users/" + user.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarPath").value(key));
    }

    @Test
    void 다시_올리면_커밋_뒤_이전_사진만_지운다() throws Exception {
        User user = saveUser();
        String first = uploadAndReadKey(user, png(100, 100));

        String second = uploadAndReadKey(user, png(120, 120));

        assertThat(second).isNotEqualTo(first);
        assertThat(avatarKeyOf(user)).isEqualTo(second);
        verify(mediaStorage, timeout(ASYNC_WAIT_MS)).delete(first);
        verify(mediaStorage, after(200).never()).delete(second);
    }

    @Test
    void 사진을_삭제하면_키를_비우고_객체를_지운다() throws Exception {
        User user = saveUser();
        String key = uploadAndReadKey(user, png(100, 100));

        mockMvc.perform(delete("/api/users/me/avatar").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isNoContent());

        assertThat(avatarKeyOf(user)).isNull();
        verify(mediaStorage, timeout(ASYNC_WAIT_MS)).delete(key);
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(jsonPath("$.avatarPath").doesNotExist());
        // 사진이 없을 때 삭제해도 같은 응답
        mockMvc.perform(delete("/api/users/me/avatar").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isNoContent());
    }

    @Test
    void 탈퇴하면_사진_객체를_지우고_키를_비운다() throws Exception {
        User user = saveUser();
        String key = uploadAndReadKey(user, png(100, 100));

        mockMvc.perform(post("/api/users/me/withdrawal")
                        .header(HttpHeaders.AUTHORIZATION, bearer(user))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        assertThat(avatarKeyOf(user)).isNull();
        verify(mediaStorage, timeout(ASYNC_WAIT_MS)).delete(key);
    }

    @Test
    void DB_반영에_실패하면_방금_올린_객체를_지운다() throws Exception {
        User user = saveUser();
        user.withdraw("unusable");
        userRepository.save(user);

        assertThatThrownBy(() -> avatarService.upload(user.getId(), png(100, 100)))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NOT_FOUND);

        ArgumentCaptor<String> uploaded = ArgumentCaptor.forClass(String.class);
        verify(mediaStorage).put(uploaded.capture(), any(), anyString(), anyString());
        verify(mediaStorage).delete(uploaded.getValue());
    }

    @Test
    void 이미지가_아니면_400이고_저장소를_부르지_않는다() throws Exception {
        User user = saveUser();

        upload(user, "hello".getBytes(StandardCharsets.UTF_8))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value("JPG 또는 PNG 이미지만 올릴 수 있습니다."));
        mockMvc.perform(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        verify(mediaStorage, never()).put(anyString(), any(), anyString(), anyString());
        assertThat(avatarKeyOf(user)).isNull();
    }

    @Test
    void 크기가_2MB를_넘는_파일은_413으로_응답한다() throws Exception {
        User user = saveUser();
        byte[] large = new byte[2 * 1024 * 1024 + 1];
        large[0] = (byte) 0xFF;
        large[1] = (byte) 0xD8;
        large[2] = (byte) 0xFF;

        upload(user, large)
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.code").value("PAYLOAD_TOO_LARGE"))
                .andExpect(jsonPath("$.message").value("사진은 2MB 이하만 올릴 수 있습니다."));
        verify(mediaStorage, never()).put(anyString(), any(), anyString(), anyString());
    }

    @Test
    void 사진_업로드는_사용자별로_한_시간에_10번까지만_받는다() throws Exception {
        User user = saveUser();
        byte[] notImage = "x".getBytes(StandardCharsets.UTF_8);
        for (int attempt = 0; attempt < 10; attempt++) {
            upload(user, notImage).andExpect(status().isBadRequest());
        }

        upload(user, notImage)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"));
        // 다른 사용자는 영향 없음
        upload(saveUser(), notImage).andExpect(status().isBadRequest());
    }

    private User saveUser() {
        String username = AuthTestClient.uniqueUsername("avatar");
        return userRepository.save(new User(username, passwordEncoder.encode(PASSWORD)));
    }

    private String bearer(User user) {
        return "Bearer " + jwtUtil.createJwtToken(user.getId());
    }

    private ResultActions upload(User user, byte[] bytes) throws Exception {
        return mockMvc.perform(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                .file(new MockMultipartFile("file", "avatar.jpg", "image/jpeg", bytes))
                .header(HttpHeaders.AUTHORIZATION, bearer(user)));
    }

    private String uploadAndReadKey(User user, byte[] bytes) throws Exception {
        String body = upload(user, bytes)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return objectMapper.readTree(body).get("avatarPath").asText();
    }

    private String avatarKeyOf(User user) {
        return userRepository.findById(user.getId()).orElseThrow().getAvatarKey();
    }

    private static byte[] png(int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
    }
}
