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

class ListBannerImageProcessorTests {

    private final ListBannerImageProcessor processor = new ListBannerImageProcessor();

    @Test
    void 큰_이미지는_16대9_가운데를_잘라_1280x720으로_줄인다() throws IOException {
        BufferedImage source = new BufferedImage(1600, 1600, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = source.createGraphics();
        graphics.setColor(Color.RED);
        graphics.fillRect(0, 0, 1600, 1600);
        graphics.setColor(Color.BLUE);
        graphics.fillRect(0, 350, 1600, 900);
        graphics.dispose();

        BufferedImage result = decode(processor.toBannerJpeg(encode(source, "jpg")));

        assertThat(result.getWidth()).isEqualTo(1280);
        assertThat(result.getHeight()).isEqualTo(720);
        Color center = new Color(result.getRGB(640, 360));
        assertThat(center.getBlue()).isGreaterThan(200);
        assertThat(center.getRed()).isLessThan(60);
    }

    @Test
    void 작은_PNG는_확대하지_않고_16대9_비율로만_자른다() throws IOException {
        BufferedImage result = decode(processor.toBannerJpeg(encode(solid(640, 640, Color.GREEN), "png")));

        assertThat(result.getWidth()).isEqualTo(640);
        assertThat(result.getHeight()).isEqualTo(360);
    }

    @Test
    void 투명한_PNG는_흰_바탕의_JPEG로_변환한다() throws IOException {
        BufferedImage transparent = new BufferedImage(320, 180, BufferedImage.TYPE_INT_ARGB);

        byte[] jpeg = processor.toBannerJpeg(encode(transparent, "png"));

        assertThat(jpeg[0] & 0xFF).isEqualTo(0xFF);
        assertThat(jpeg[1] & 0xFF).isEqualTo(0xD8);
        Color pixel = new Color(decode(jpeg).getRGB(160, 90));
        assertThat(pixel.getRed()).isGreaterThan(245);
        assertThat(pixel.getGreen()).isGreaterThan(245);
        assertThat(pixel.getBlue()).isGreaterThan(245);
    }

    @Test
    void JPG와_PNG가_아니면_거부한다() throws IOException {
        assertBadRequest("hello".getBytes(StandardCharsets.UTF_8), "JPG 또는 PNG");
        assertBadRequest(encode(solid(200, 200, Color.RED), "gif"), "JPG 또는 PNG");
    }

    @Test
    void 크기_범위를_벗어나면_거부한다() throws IOException {
        assertBadRequest(encode(solid(63, 200, Color.RED), "png"), "64~4096px");
        assertBadRequest(encode(new BufferedImage(4097, 200, BufferedImage.TYPE_INT_RGB), "png"), "64~4096px");
    }

    @Test
    void 손상된_이미지는_거부한다() {
        byte[] broken = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00, 0x01, 0x02};

        assertBadRequest(broken, "읽을 수 없습니다");
    }

    private void assertBadRequest(byte[] bytes, String message) {
        assertThatThrownBy(() -> processor.toBannerJpeg(bytes))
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

    private static byte[] encode(BufferedImage image, String format) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, out)).isTrue();
        return out.toByteArray();
    }

    private static BufferedImage decode(byte[] bytes) throws IOException {
        return ImageIO.read(new ByteArrayInputStream(bytes));
    }
}
