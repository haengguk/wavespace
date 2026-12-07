package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ProfilePickRequestDto;
import io.github.haengguk.wavespace.dto.ProfilePickResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.ProfilePick;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ProfilePickRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class ProfilePickService {

    public static final int SLOT_COUNT = 4;

    private final UserRepository userRepository;
    private final ProfilePickRepository profilePickRepository;
    private final SongService songService;
    private final AlbumService albumService;
    private final ProfilePickWriter profilePickWriter;

    public ProfilePickService(UserRepository userRepository, ProfilePickRepository profilePickRepository,
            SongService songService, AlbumService albumService, ProfilePickWriter profilePickWriter) {
        this.userRepository = userRepository;
        this.profilePickRepository = profilePickRepository;
        this.songService = songService;
        this.albumService = albumService;
        this.profilePickWriter = profilePickWriter;
    }

    @Transactional(readOnly = true)
    public List<ProfilePickResponseDto> getPicks(Long userId) {
        // 없는 사용자와 탈퇴한 사용자는 구분하지 않고 같은 404
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        return profilePickRepository.findByUserIdWithTarget(userId).stream().map(ProfilePickResponseDto::from).toList();
    }

    // iTunes 조회 중 DB 커넥션을 잡지 않도록 트랜잭션 밖에서 실행. 검증과 조회를 마친 뒤에만 교체 트랜잭션 시작
    @Transactional(propagation = Propagation.NEVER)
    public List<ProfilePickResponseDto> replacePicks(Long userId, List<ProfilePickRequestDto> requests) {
        validate(requests);

        Map<Integer, Song> songs = new LinkedHashMap<>();
        Map<Integer, Album> albums = new LinkedHashMap<>();
        for (ProfilePickRequestDto request : requests) {
            if (request.type() == ReviewTargetType.SONG) {
                songs.put(request.position(), songService.findOrCreate(request.itunesId()));
            } else {
                albums.put(request.position(), albumService.findOrCreate(request.itunesId()));
            }
        }

        List<ProfilePick> saved = profilePickWriter.replace(userId, songs, albums);
        return saved.stream().map(ProfilePickResponseDto::from).toList();
    }

    private void validate(List<ProfilePickRequestDto> requests) {
        if (requests == null || requests.size() > SLOT_COUNT) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "최애는 최대 " + SLOT_COUNT + "개까지 고를 수 있습니다.");
        }
        Set<Integer> positions = new HashSet<>();
        Set<String> targets = new HashSet<>();
        for (ProfilePickRequestDto request : requests) {
            if (request == null || request.position() == null || request.type() == null
                    || request.itunesId() == null || request.itunesId() <= 0) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "칸 번호, 종류, 대상 번호가 필요합니다.");
            }
            if (request.type() == ReviewTargetType.ARTIST) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "아티스트는 대표 픽에 쓸 수 없습니다.");
            }
            if (request.position() < 1 || request.position() > SLOT_COUNT) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "칸 번호는 1부터 " + SLOT_COUNT + "까지입니다.");
            }
            if (!positions.add(request.position())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "같은 칸을 두 번 지정할 수 없습니다.");
            }
            if (!targets.add(request.type() + ":" + request.itunesId())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "같은 곡이나 앨범을 두 칸에 넣을 수 없습니다.");
            }
        }
    }
}
