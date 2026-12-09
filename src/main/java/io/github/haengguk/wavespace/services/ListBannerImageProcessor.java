package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import org.springframework.stereotype.Component;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.Iterator;

// 업로드 바이트 검증 후 메타데이터 없는 16:9 JPEG 배너 생성
@Component
public class ListBannerImageProcessor {

    public static final int MAX_OUTPUT_WIDTH = 1280;
    public static final int MAX_OUTPUT_HEIGHT = 720;
    public static final int MIN_SIDE = 64;
    public static final int MAX_SIDE = 4096;
    public static final String CONTENT_TYPE = "image/jpeg";
    private static final float JPEG_QUALITY = 0.85f;
    private static final double TARGET_RATIO = 16.0 / 9.0;

    private static final byte[] JPEG_MAGIC = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final byte[] PNG_MAGIC = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    static final String UNSUPPORTED_FORMAT = "JPG 또는 PNG 이미지만 올릴 수 있습니다.";
    static final String INVALID_SIZE = "배너 이미지는 가로·세로 " + MIN_SIDE + "~" + MAX_SIDE + "px만 올릴 수 있습니다.";
    static final String UNREADABLE = "이미지를 읽을 수 없습니다. 다른 파일로 다시 시도해 주세요.";

    public byte[] toBannerJpeg(byte[] bytes) {
        String format = detectFormat(bytes);
        BufferedImage source = decode(bytes, format);
        return encodeJpeg(cropAndScale(source));
    }

    // Content-Type 헤더 대신 파일 앞 바이트로 형식 판별
    private static String detectFormat(byte[] bytes) {
        if (startsWith(bytes, JPEG_MAGIC)) {
            return "jpeg";
        }
        if (startsWith(bytes, PNG_MAGIC)) {
            return "png";
        }
        throw new BusinessException(ErrorCode.BAD_REQUEST, UNSUPPORTED_FORMAT);
    }

    private static boolean startsWith(byte[] bytes, byte[] magic) {
        return bytes.length >= magic.length && Arrays.equals(bytes, 0, magic.length, magic, 0, magic.length);
    }

    // 디코드 전 헤더 크기 선검증 및 메모리 캐시 사용
    private static BufferedImage decode(byte[] bytes, String format) {
        Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(format);
        if (!readers.hasNext()) {
            throw new IllegalStateException("이미지 리더 없음: " + format);
        }
        ImageReader reader = readers.next();
        try (ImageInputStream input = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            reader.setInput(input, true, true);
            int width = reader.getWidth(0);
            int height = reader.getHeight(0);
            if (width < MIN_SIDE || height < MIN_SIDE || width > MAX_SIDE || height > MAX_SIDE) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, INVALID_SIZE);
            }
            return reader.read(0);
        } catch (BusinessException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, UNREADABLE);
        } finally {
            reader.dispose();
        }
    }

    // 가운데 16:9 영역 추출 후 최대 1280x720으로 단계 축소. 투명 배경은 흰색 채움
    private static BufferedImage cropAndScale(BufferedImage source) {
        int srcW = source.getWidth();
        int srcH = source.getHeight();
        double ratio = (double) srcW / srcH;

        int cropW = srcW;
        int cropH = srcH;
        if (ratio > TARGET_RATIO) {
            cropW = Math.max(1, (int) Math.round(srcH * TARGET_RATIO));
        } else if (ratio < TARGET_RATIO) {
            cropH = Math.max(1, (int) Math.round(srcW / TARGET_RATIO));
        }
        int x = Math.max(0, (srcW - cropW) / 2);
        int y = Math.max(0, (srcH - cropH) / 2);
        BufferedImage cropped = source.getSubimage(x, y, Math.min(cropW, srcW - x), Math.min(cropH, srcH - y));
        BufferedImage current = flatten(cropped);

        int targetW = Math.min(current.getWidth(), MAX_OUTPUT_WIDTH);
        int targetH = Math.min(current.getHeight(), MAX_OUTPUT_HEIGHT);
        while (current.getWidth() > targetW || current.getHeight() > targetH) {
            int nextW = Math.max(targetW, current.getWidth() / 2);
            int nextH = Math.max(targetH, current.getHeight() / 2);
            current = resize(current, nextW, nextH);
        }
        return current;
    }

    private static BufferedImage flatten(BufferedImage source) {
        BufferedImage result = new BufferedImage(source.getWidth(), source.getHeight(), BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = result.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, source.getWidth(), source.getHeight());
            graphics.drawImage(source, 0, 0, null);
        } finally {
            graphics.dispose();
        }
        return result;
    }

    private static BufferedImage resize(BufferedImage source, int width, int height) {
        BufferedImage result = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = result.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
        }
        return result;
    }

    // 메타데이터 없이 픽셀만 기록(EXIF·ICC 제거)
    private static byte[] encodeJpeg(BufferedImage image) {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        param.setCompressionQuality(JPEG_QUALITY);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream output = new MemoryCacheImageOutputStream(bytes)) {
            writer.setOutput(output);
            writer.write(null, new IIOImage(image, null, null), param);
        } catch (IOException e) {
            throw new IllegalStateException("JPEG 저장 실패", e);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
