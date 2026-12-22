package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistInfoDto;
import io.github.haengguk.wavespace.dto.ArtistPhotoResponseDto;
import io.github.haengguk.wavespace.dto.ArtistProfileResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSearchResponseDto;
import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.MusicRatingsResponseDto;
import io.github.haengguk.wavespace.dto.MusicRatingsResponseDto.Rating;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRelationRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistImageOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver.Resolved;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
public class MusicSearchService {

    private static final String CLEANED = "cleaned";
    private static final int MAX_LOOKUP_IDS = 100;

    private final ItunesClient itunesClient;
    private final SongRepository songRepository;
    private final ArtistRepository artistRepository;
    private final AlbumRepository albumRepository;
    private final ItunesArtistResolver artistResolver;
    private final ArtistImageOnDemandService onDemandImages;
    private final ArtistMediaResolver artistMedia;
    private final ArtistRelationRepository artistRelationRepository;

    public MusicSearchService(ItunesClient itunesClient, SongRepository songRepository,
            ArtistRepository artistRepository, AlbumRepository albumRepository, ItunesArtistResolver artistResolver,
            ArtistImageOnDemandService onDemandImages, ArtistMediaResolver artistMedia,
            ArtistRelationRepository artistRelationRepository) {
        this.itunesClient = itunesClient;
        this.songRepository = songRepository;
        this.artistRepository = artistRepository;
        this.albumRepository = albumRepository;
        this.artistResolver = artistResolver;
        this.onDemandImages = onDemandImages;
        this.artistMedia = artistMedia;
        this.artistRelationRepository = artistRelationRepository;
    }

    // 뮤직비디오는 곡으로 저장하지 않도록 곡 항목만 반환
    public Optional<ItunesResultDto> lookupTrack(Long trackId) {
        return itunesClient.lookup(trackId).filter(SearchResultDuplicates::isSong);
    }

    // 곡·앨범 상세를 연 사용자가 아티스트 화면으로 넘어가기 전에 사진을 미리 수집.
    // 이미 등록된 아티스트만 대상이고 iTunes로 새로 등록하지 않음. 실패해도 상세 응답에는 영향 없음
    public void prefetchArtistMedia(Long itunesArtistId) {
        if (itunesArtistId == null) {
            return;
        }
        try {
            artistRepository.findByItunesArtistId(itunesArtistId).ifPresent(onDemandImages::prefetch);
        } catch (RuntimeException e) {
            log.debug("아티스트 사진 선행 수집 요청 실패: {}", e.getClass().getSimpleName());
        }
    }

    public Optional<ItunesAlbumLookup> lookupAlbum(Long collectionId) {
        return itunesClient.lookupAlbum(collectionId);
    }

    public List<ItunesResultDto> searchMusic(String term, String type) {
        if (term == null || term.trim().isEmpty()) {
            return Collections.emptyList();
        }

        if ("album".equalsIgnoreCase(type)) {
            return searchAlbums(term);
        }

        List<ItunesResultDto> results = itunesClient.search(term, type).stream()
                .map(ItunesResultDto::copy)
                .toList();

        List<Long> trackIds = results.stream()
                .map(ItunesResultDto::getTrackId)
                .filter(Objects::nonNull)
                .toList();
        if (trackIds.isEmpty()) {
            return SearchResultDuplicates.representatives(results);
        }

        Map<Long, Song> songsByTrackId = songRepository.findByItunesTrackIdIn(trackIds).stream()
                .collect(Collectors.toMap(Song::getItunesTrackId, song -> song));
        for (ItunesResultDto result : results) {
            Song dbSong = songsByTrackId.get(result.getTrackId());
            if (dbSong != null) {
                result.setReviewCount(dbSong.getReviewCount());
                result.setAverageRating(dbSong.getAverageRating());
            }
        }
        // 리뷰가 달린 버전을 대표로 고를 수 있도록 통계를 채운 뒤 중복 제거
        return SearchResultDuplicates.representatives(results);
    }

    public List<ArtistSearchResponseDto> searchArtists(String term) {
        if (term == null || term.isBlank()) {
            return List.of();
        }
        return itunesClient.searchArtists(term).stream()
                .filter(result -> result.getArtistId() != null && result.getArtistName() != null)
                .map(result -> new ArtistSearchResponseDto(result.getArtistName(), result.getArtistId()))
                .toList();
    }

    // 브라우저가 iTunes에서 직접 받은 검색 결과에 붙일 리뷰 통계. 한 번에 받는 번호 수는 iTunes 검색 결과 수에 여유를 둔 값
    public MusicRatingsResponseDto getRatings(List<Long> trackIds, List<Long> collectionIds) {
        if (trackIds.size() > MAX_LOOKUP_IDS || collectionIds.size() > MAX_LOOKUP_IDS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "한 번에 " + MAX_LOOKUP_IDS + "개까지 조회할 수 있습니다.");
        }
        List<Rating> songs = trackIds.isEmpty() ? List.of() : songRepository.findByItunesTrackIdIn(trackIds).stream()
                .filter(song -> song.getReviewCount() > 0)
                .map(Rating::from)
                .toList();
        List<Rating> albums = collectionIds.isEmpty() ? List.of()
                : albumRepository.findByItunesCollectionIdIn(collectionIds).stream()
                .filter(album -> album.getReviewCount() > 0)
                .map(Rating::from)
                .toList();
        return new MusicRatingsResponseDto(songs, albums);
    }

    // 검색 결과의 아티스트에 붙일 저장된 사진. 입력할 때마다 부르므로 iTunes 확인·사진 수집은 하지 않음
    public List<ArtistPhotoResponseDto> getArtistPhotos(List<Long> itunesArtistIds) {
        if (itunesArtistIds.size() > MAX_LOOKUP_IDS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "한 번에 " + MAX_LOOKUP_IDS + "개까지 조회할 수 있습니다.");
        }
        if (itunesArtistIds.isEmpty()) {
            return List.of();
        }
        return artistRepository.findByItunesArtistIdIn(itunesArtistIds).stream()
                .map(artist -> new ArtistPhotoResponseDto(artist.getItunesArtistId(), artistMedia.image(artist)))
                .filter(photo -> photo.image() != null)
                .toList();
    }

    // 저장된 앨범의 통계는 캐시된 결과가 아니라 복사본에만 채움. 앨범 id는 IN 쿼리 한 번으로 조회
    private List<ItunesResultDto> searchAlbums(String term) {
        List<ItunesResultDto> results = itunesClient.searchAlbums(term).stream()
                .map(ItunesResultDto::copy)
                .toList();
        List<Long> collectionIds = results.stream()
                .map(ItunesResultDto::getCollectionId)
                .filter(Objects::nonNull)
                .toList();
        if (collectionIds.isEmpty()) {
            return results;
        }

        Map<Long, Album> albumsById = albumRepository.findByItunesCollectionIdIn(collectionIds).stream()
                .collect(Collectors.toMap(Album::getItunesCollectionId, album -> album));
        for (ItunesResultDto result : results) {
            Album stored = albumsById.get(result.getCollectionId());
            if (stored != null) {
                result.setReviewCount(stored.getReviewCount());
                result.setAverageRating(stored.getAverageRating());
            }
        }
        return results;
    }

    // 아티스트 ID를 알면 그 아티스트의 앨범만 조회. 기본 스토어에 없으면 KR 스토어로 보완.
    // ID를 모르면 이름 검색 결과 중 아티스트 이름이 같은 앨범만 남김(제목만 같은 남의 앨범 제외)
    public List<ItunesResultDto> getArtistAlbums(String artistName, Long itunesArtistId) {
        if (itunesArtistId != null) {
            List<ItunesResultDto> albums = itunesClient.lookupArtistAlbums(itunesArtistId, null);
            if (albums.isEmpty()) {
                albums = itunesClient.lookupArtistAlbums(itunesArtistId, "KR");
            }
            if (!albums.isEmpty()) {
                return newestFirst(withoutCleanDuplicates(albums));
            }
        }
        if (artistName == null || artistName.trim().isEmpty()) {
            return Collections.emptyList();
        }

        String name = artistName.trim();
        return newestFirst(withoutCleanDuplicates(itunesClient.searchAlbums(name).stream()
                .filter(album -> album.getArtistName() != null && album.getArtistName().trim().equalsIgnoreCase(name))
                .toList()));
    }

    // 같은 이름의 원본이 있으면 클린 판은 뺌. 클린 판만 있는 앨범은 남김
    private List<ItunesResultDto> withoutCleanDuplicates(List<ItunesResultDto> albums) {
        Set<String> originals = albums.stream()
                .filter(album -> !CLEANED.equals(album.getCollectionExplicitness()))
                .map(ItunesResultDto::getCollectionName)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        return albums.stream()
                .filter(album -> !CLEANED.equals(album.getCollectionExplicitness())
                        || !originals.contains(album.getCollectionName()))
                .toList();
    }

    private List<ItunesResultDto> newestFirst(List<ItunesResultDto> albums) {
        return albums.stream()
                .sorted(Comparator.comparing(
                        (ItunesResultDto album) -> album.getReleaseDate() != null ? album.getReleaseDate() : "")
                        .reversed())
                .toList();
    }

    // iTunes 아티스트 ID를 알면 그 ID로, 모르면 같은 이름의 곡이 가장 많은 ID로 찾는다.
    // 처음 보는 아티스트는 iTunes로 확인해 등록하고, 사진이 아직 없으면 즉시 수집을 큐에 넣고 바로 응답
    public ArtistProfileResponseDto getArtistProfile(String artistName, Long itunesArtistId) {
        Long artistId = itunesArtistId != null ? itunesArtistId : songRepository
                .findArtistIdsByExactName(artistName, PageRequest.of(0, 1)).stream().findFirst().orElse(null);
        Optional<Artist> artist = artistId == null ? Optional.empty() : artistRepository.findByItunesArtistId(artistId);
        if (artist.isEmpty()) {
            Optional<Resolved> resolved = registerQuietly(artistName, artistId);
            if (resolved.isPresent()) {
                artistId = resolved.get().itunesArtistId();
                artist = artistRepository.findByItunesArtistId(artistId);
            }
        }
        if (artist.isEmpty()) {
            return ArtistProfileResponseDto.withoutImage(artistId, artistName);
        }
        Artist found = artist.get();
        boolean collecting = onDemandImages.request(found);
        ArtistInfoDto info = found.getInfoStatus() == ArtistImageStatus.FOUND
                ? ArtistInfoDto.of(found, artistRelationRepository.findByArtistIdOrdered(found.getId()))
                : null;
        return ArtistProfileResponseDto.of(found.getItunesArtistId(), found.getName(), artistMedia.image(found),
                artistMedia.banner(found), info, collecting);
    }

    // 사진은 없어도 화면을 쓸 수 있으므로 iTunes 실패는 사진 없음으로 처리
    private Optional<Resolved> registerQuietly(String artistName, Long itunesArtistId) {
        try {
            return artistResolver.registerFromItunes(artistName, itunesArtistId);
        } catch (RuntimeException e) {
            log.warn("아티스트 프로필용 iTunes 확인 실패: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}
