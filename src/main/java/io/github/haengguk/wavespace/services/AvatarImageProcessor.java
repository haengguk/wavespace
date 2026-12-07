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

// 올라온 바이트를 검사해 메타데이터 없는 정사각 JPEG로 다시 저장. 브라우저 처리 결과를 믿지 않고 서버에서 한 번 더 확인
@Component
public class AvatarImageProcessor {

    public static final int OUTPUT_SIZE = 512;
    public static final int MIN_SIDE = 64;
    public static final int MAX_SIDE = 2048;
    public static final String CONTENT_TYPE = "image/jpeg";
    private static final float JPEG_QUALITY = 0.85f;

    private static final byte[] JPEG_MAGIC = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final byte[] PNG_MAGIC = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    static final String UNSUPPORTED_FORMAT = "JPG 또는 PNG 이미지만 올릴 수 있습니다.";
    static final String INVALID_SIZE = "사진은 가로·세로 " + MIN_SIDE + "~" + MAX_SIDE + "px만 올릴 수 있습니다.";
    static final String UNREADABLE = "사진을 읽을 수 없습니다. 다른 파일로 다시 시도해 주세요.";

    public byte[] toAvatarJpeg(byte[] bytes) {
        String format = detectFormat(bytes);
        BufferedImage source = decode(bytes, format);
        return encodeJpeg(squareAndScale(source));
    }

    // Content-Type 헤더 대신 파일 앞 바이트로 판별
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

    // 큰 이미지가 메모리를 차지하기 전에 머리글의 가로·세로로 먼저 거름
    private static BufferedImage decode(byte[] bytes, String format) {
        Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(format);
        if (!readers.hasNext()) {
            throw new IllegalStateException("이미지 리더 없음: " + format);
        }
        ImageReader reader = readers.next();
        // ImageIO 기본값은 임시 파일 캐시라 컨테이너 디스크를 쓰지 않도록 메모리 캐시 사용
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

    // 가운데 정사각만 남기고 512보다 크면 축소. 투명 영역은 JPEG에 담을 수 없어 흰색 바탕
    private static BufferedImage squareAndScale(BufferedImage source) {
        int side = Math.min(source.getWidth(), source.getHeight());
        BufferedImage square = source.getSubimage(
                (source.getWidth() - side) / 2, (source.getHeight() - side) / 2, side, side);
        BufferedImage current = flatten(square, side);
        int target = Math.min(side, OUTPUT_SIZE);
        // 한 번에 크게 줄이면 쌍선형 보간이 픽셀을 건너뛰어 거칠어지므로 절반씩 단계 축소
        while (current.getWidth() > target) {
            int next = Math.max(target, current.getWidth() / 2);
            current = resize(current, next);
        }
        return current;
    }

    private static BufferedImage flatten(BufferedImage source, int side) {
        BufferedImage result = new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = result.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, side, side);
            graphics.drawImage(source, 0, 0, null);
        } finally {
            graphics.dispose();
        }
        return result;
    }

    private static BufferedImage resize(BufferedImage source, int side) {
        BufferedImage result = new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = result.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, 0, 0, side, side, null);
        } finally {
            graphics.dispose();
        }
        return result;
    }

    // 메타데이터 없이 픽셀만 기록하므로 EXIF·ICC 미포함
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
