package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AvatarImageProcessorTests {

    private final AvatarImageProcessor processor = new AvatarImageProcessor();

    @Test
    void 큰_JPEG는_가운데를_잘라_512_정사각으로_줄인다() throws IOException {
        // 왼쪽 띠는 빨강, 가운데는 파랑. 가운데 정사각만 남으면 결과 전체가 파랑
        BufferedImage source = new BufferedImage(1600, 1000, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = source.createGraphics();
        graphics.setColor(Color.RED);
        graphics.fillRect(0, 0, 1600, 1000);
        graphics.setColor(Color.BLUE);
        graphics.fillRect(300, 0, 1000, 1000);
        graphics.dispose();

        BufferedImage result = decode(processor.toAvatarJpeg(encode(source, "jpg")));

        assertThat(result.getWidth()).isEqualTo(512);
        assertThat(result.getHeight()).isEqualTo(512);
        assertThat(isBlueish(result.getRGB(2, 256))).isTrue();
        assertThat(isBlueish(result.getRGB(509, 256))).isTrue();
    }

    @Test
    void 한_변이_512보다_작은_사진은_확대하지_않고_정사각으로만_자른다() throws IOException {
        BufferedImage result = decode(processor.toAvatarJpeg(encode(solid(300, 200, Color.GREEN), "png")));

        assertThat(result.getWidth()).isEqualTo(200);
        assertThat(result.getHeight()).isEqualTo(200);
    }

    @Test
    void 투명한_PNG는_흰_바탕의_JPEG가_된다() throws IOException {
        BufferedImage transparent = new BufferedImage(128, 128, BufferedImage.TYPE_INT_ARGB);

        byte[] jpeg = processor.toAvatarJpeg(encode(transparent, "png"));

        assertThat(jpeg[0] & 0xFF).isEqualTo(0xFF);
        assertThat(jpeg[1] & 0xFF).isEqualTo(0xD8);
        Color pixel = new Color(decode(jpeg).getRGB(64, 64));
        assertThat(pixel.getRed()).isGreaterThan(245);
        assertThat(pixel.getGreen()).isGreaterThan(245);
        assertThat(pixel.getBlue()).isGreaterThan(245);
    }

    @Test
    void 원본의_EXIF는_결과에_남지_않는다() throws IOException {
        byte[] jpeg = encode(solid(200, 200, Color.GRAY), "jpg");
        byte[] withExif = insertAfterSoi(jpeg, exifSegment("GPS 37.5665,126.9780"));
        assertThat(contains(withExif, "Exif")).isTrue();

        byte[] result = processor.toAvatarJpeg(withExif);

        assertThat(contains(result, "Exif")).isFalse();
        assertThat(contains(result, "GPS")).isFalse();
        assertThat(hasMarker(result, 0xE1)).isFalse();
    }

    @Test
    void JPG와_PNG가_아니면_거부한다() throws IOException {
        assertBadRequest("hello".getBytes(StandardCharsets.UTF_8), "JPG 또는 PNG");
        assertBadRequest(encode(solid(100, 100, Color.RED), "gif"), "JPG 또는 PNG");
        assertBadRequest(new byte[]{(byte) 0xFF, (byte) 0xD8}, "JPG 또는 PNG");
    }

    @Test
    void 한_변이_2048을_넘거나_64보다_작으면_거부한다() throws IOException {
        assertBadRequest(encode(new BufferedImage(2049, 100, BufferedImage.TYPE_INT_RGB), "png"), "64~2048px");
        assertBadRequest(encode(solid(63, 300, Color.RED), "png"), "64~2048px");
    }

    @Test
    void 머리만_맞고_내용이_깨진_파일은_거부한다() {
        byte[] broken = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00, 0x01, 0x02, 0x03};

        assertBadRequest(broken, "읽을 수 없습니다");
    }

    private void assertBadRequest(byte[] bytes, String message) {
        assertThatThrownBy(() -> processor.toAvatarJpeg(bytes))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining(message)
                .extracting("errorCode").isEqualTo(ErrorCode.BAD_REQUEST);
    }

    private static BufferedImage solid(int width, int height, Color color) {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(color);
        graphics.fillRect(0, 0, width, height);
        graphics.dispose();
        return image;
    }

    private static boolean isBlueish(int rgb) {
        Color color = new Color(rgb);
        return color.getBlue() > 200 && color.getRed() < 60;
    }

    private static byte[] encode(BufferedImage image, String format) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, out)).isTrue();
        return out.toByteArray();
    }

    private static BufferedImage decode(byte[] bytes) throws IOException {
        return ImageIO.read(new ByteArrayInputStream(bytes));
    }

    // APP1(EXIF) 세그먼트: FF E1, 길이(자신 포함 2바이트), "Exif\0\0", 내용
    private static byte[] exifSegment(String payload) {
        byte[] body = ("Exif\0\0" + payload).getBytes(StandardCharsets.US_ASCII);
        int length = body.length + 2;
        byte[] segment = new byte[body.length + 4];
        segment[0] = (byte) 0xFF;
        segment[1] = (byte) 0xE1;
        segment[2] = (byte) (length >> 8);
        segment[3] = (byte) length;
        System.arraycopy(body, 0, segment, 4, body.length);
        return segment;
    }

    private static byte[] insertAfterSoi(byte[] jpeg, byte[] segment) {
        byte[] result = new byte[jpeg.length + segment.length];
        System.arraycopy(jpeg, 0, result, 0, 2);
        System.arraycopy(segment, 0, result, 2, segment.length);
        System.arraycopy(jpeg, 2, result, 2 + segment.length, jpeg.length - 2);
        return result;
    }

    private static boolean contains(byte[] bytes, String text) {
        return new String(bytes, StandardCharsets.ISO_8859_1).contains(text);
    }

    // 압축 데이터 시작(SOS) 전의 머리글 구간에서만 마커 확인
    private static boolean hasMarker(byte[] jpeg, int marker) {
        int index = 2;
        while (index + 3 < jpeg.length && (jpeg[index] & 0xFF) == 0xFF) {
            int current = jpeg[index + 1] & 0xFF;
            if (current == marker) {
                return true;
            }
            if (current == 0xDA) {
                return false;
            }
            int length = ((jpeg[index + 2] & 0xFF) << 8) | (jpeg[index + 3] & 0xFF);
            index += 2 + length;
        }
        return false;
    }
}
