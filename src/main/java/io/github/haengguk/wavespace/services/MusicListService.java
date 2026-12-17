package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.MusicListDetailResponseDto;
import io.github.haengguk.wavespace.dto.MusicListItemResponseDto;
import io.github.haengguk.wavespace.dto.MusicListItemUpdateRequestDto;
import io.github.haengguk.wavespace.dto.MusicListLikeResponseDto;
import io.github.haengguk.wavespace.dto.MusicListRequestDto;
import io.github.haengguk.wavespace.dto.MusicListSummaryResponseDto;
import io.github.haengguk.wavespace.dto.MyMusicListResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListItem;
import io.github.haengguk.wavespace.models.MusicListLike;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.MusicListItemRepository;
import io.github.haengguk.wavespace.repositories.MusicListLikeRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class MusicListService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;
    public static final int DEFAULT_RELATED_SIZE = 3;
    public static final int MAX_RELATED_SIZE = 20;
    public static final int DEFAULT_SEARCH_SIZE = 5;
    public static final int MAX_SEARCH_SIZE = 20;
    private static final int MAX_TITLE_LENGTH = 100;

    private static final String NOT_FOUND_MESSAGE = "해당 리스트가 없습니다.";

    private final MusicListRepository musicListRepository;
    private final MusicListItemRepository musicListItemRepository;
    private final MusicListLikeRepository musicListLikeRepository;
    private final UserRepository userRepository;
    private final ActivityRepository activityRepository;
    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;
    private final MusicListSummaryAssembler summaryAssembler;
    private final NotificationService notificationService;
    private final ArtistMediaResolver artistMedia;

    public MusicListService(MusicListRepository musicListRepository, MusicListItemRepository musicListItemRepository,
            MusicListLikeRepository musicListLikeRepository, UserRepository userRepository,
            ActivityRepository activityRepository, SongRepository songRepository, AlbumRepository albumRepository,
            ArtistRepository artistRepository, MusicListSummaryAssembler summaryAssembler,
            NotificationService notificationService, ArtistMediaResolver artistMedia) {
        this.musicListRepository = musicListRepository;
        this.musicListItemRepository = musicListItemRepository;
        this.musicListLikeRepository = musicListLikeRepository;
        this.userRepository = userRepository;
        this.activityRepository = activityRepository;
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
        this.summaryAssembler = summaryAssembler;
        this.notificationService = notificationService;
        this.artistMedia = artistMedia;
    }

    public Page<MusicListSummaryResponseDto> getPublicLists(String sort, int page, int size) {
        Sort order = switch (sort == null ? "popular" : sort) {
            case "popular" -> Sort.by(Sort.Order.desc("likeCount"), Sort.Order.desc("id"));
            case "recent" -> Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id"));
            default -> throw new BusinessException(ErrorCode.BAD_REQUEST, "정렬은 popular 또는 recent만 쓸 수 있습니다.");
        };
        return toSummaryPage(musicListRepository.findPublic(pageOf(page, size, order)));
    }

    // 제목 최대 길이보다 긴 검색어는 어떤 리스트와도 맞지 않아 조회 생략
    public List<MusicListSummaryResponseDto> searchPublicLists(String query, int size) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        String title = query.strip().toLowerCase(Locale.ROOT);
        if (title.codePointCount(0, title.length()) > MAX_TITLE_LENGTH) {
            return List.of();
        }
        String keyword = escapeLike(title);
        int limit = size < 1 ? DEFAULT_SEARCH_SIZE : Math.min(size, MAX_SEARCH_SIZE);
        return summaryAssembler.toSummaries(
                musicListRepository.searchPublicByTitle("%" + keyword + "%", keyword + "%", PageRequest.of(0, limit)));
    }

    public Page<MusicListSummaryResponseDto> getUserLists(Long userId, Long viewerId, int page, int size) {
        // 없는 사용자와 탈퇴한 사용자는 구분하지 않고 같은 404
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        // 비로그인은 어떤 사용자와도 일치하지 않는 번호로 대체. 고정 우선 정렬은 쿼리에 포함
        Long viewer = viewerId == null ? -1L : viewerId;
        return toSummaryPage(musicListRepository.findByOwner(userId, viewer, pageOf(page, size, Sort.unsorted())));
    }

    // 곡·앨범이 아직 저장되지 않았으면 담긴 리스트가 없으므로 모두 contains=false
    public List<MyMusicListResponseDto> getMyLists(Long userId, ReviewTargetType type, Long itunesId) {
        if ((type == null) != (itunesId == null)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "type과 itunesId는 함께 보내야 합니다.");
        }
        List<MusicList> lists = musicListRepository.findAllByOwner(userId);
        Set<Long> containing = findContainingListIds(lists, type, itunesId);
        Map<Long, List<String>> previews = summaryAssembler.previewImages(lists.stream().map(MusicList::getId).toList());
        return lists.stream()
                .map(list -> MyMusicListResponseDto.of(list, containing.contains(list.getId()),
                        previews.getOrDefault(list.getId(), List.of())))
                .toList();
    }

    public List<MusicListSummaryResponseDto> getListsBySong(Long songId, int size) {
        return summaryAssembler.toSummaries(
                musicListRepository.findPublicBySong(songId, PageRequest.of(0, relatedSizeOf(size))));
    }

    public List<MusicListSummaryResponseDto> getListsByAlbum(Long itunesCollectionId, int size) {
        return summaryAssembler.toSummaries(
                musicListRepository.findPublicByAlbum(itunesCollectionId, PageRequest.of(0, relatedSizeOf(size))));
    }

    public List<MusicListSummaryResponseDto> getListsByArtist(Long itunesArtistId, int size) {
        return summaryAssembler.toSummaries(
                musicListRepository.findPublicByArtist(itunesArtistId, PageRequest.of(0, relatedSizeOf(size))));
    }

    public MusicListDetailResponseDto getDetail(Long listId, Long viewerId) {
        // 빈 리스트는 작성자 외에는 존재하지 않는 것과 같게 404
        MusicList list = musicListRepository.findDetailById(listId)
                .filter(found -> found.isVisibleTo(viewerId))
                .orElseThrow(this::notFound);
        List<MusicListItem> items = musicListItemRepository.findByListIdWithTarget(listId);
        boolean liked = viewerId != null && musicListLikeRepository.existsByUserIdAndListId(viewerId, listId);
        return MusicListDetailResponseDto.of(list, toItemResponses(items), liked);
    }

    @Transactional
    public MusicListDetailResponseDto create(Long userId, MusicListRequestDto request) {
        User user = userRepository.getReferenceById(userId);
        MusicList list = new MusicList(user, request.title().trim(), normalizeDescription(request.description()),
                Boolean.TRUE.equals(request.ranked()), Boolean.TRUE.equals(request.isPrivate()));
        applyPinned(list, userId, request.pinned());
        musicListRepository.save(list);
        activityRepository.save(Activity.ofList(list));
        return MusicListDetailResponseDto.of(list, List.of(), false);
    }

    @Transactional
    public MusicListDetailResponseDto update(Long listId, Long userId, MusicListRequestDto request) {
        MusicList list = lockOwnedList(listId, userId);
        boolean ranked = request.ranked() == null ? list.isRanked() : request.ranked();
        boolean isPrivate = request.isPrivate() == null ? list.isPrivate() : request.isPrivate();
        list.edit(request.title().trim(), normalizeDescription(request.description()), ranked, isPrivate);
        applyPinned(list, userId, request.pinned());

        List<MusicListItem> items = musicListItemRepository.findByListIdWithTarget(listId);
        boolean liked = musicListLikeRepository.existsByUserIdAndListId(userId, listId);
        return MusicListDetailResponseDto.of(list, toItemResponses(items), liked);
    }

    @Transactional
    public void delete(Long listId, Long userId) {
        lockOwnedList(listId, userId).markDeleted();
    }

    // 신고 숨기기. 작성자 확인만 생략한 작성자 삭제와 같은 경로
    @Transactional
    public void hide(Long listId) {
        musicListRepository.findByIdForUpdate(listId).orElseThrow(this::notFound).markDeleted();
    }

    // 요청 순서가 새 순서이고 요청에 없는 항목은 삭제. 위치 유니크는 커밋 시점에 검사하므로 맞바꿔도 충돌 없음
    @Transactional
    public List<MusicListItemResponseDto> replaceItems(Long listId, Long userId,
            List<MusicListItemUpdateRequestDto> requests) {
        MusicList list = lockOwnedList(listId, userId);
        if (requests == null || requests.size() > MusicList.MAX_ITEMS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "항목은 최대 " + MusicList.MAX_ITEMS + "개까지 담을 수 있습니다.");
        }

        List<MusicListItem> current = musicListItemRepository.findByListIdWithTarget(listId);
        Map<Long, MusicListItem> currentById = current.stream()
                .collect(Collectors.toMap(MusicListItem::getId, Function.identity()));

        Set<Long> requestedIds = new HashSet<>();
        for (MusicListItemUpdateRequestDto request : requests) {
            if (request == null || request.itemId() == null) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "항목 번호가 필요합니다.");
            }
            if (!currentById.containsKey(request.itemId())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "이 리스트에 없는 항목입니다.");
            }
            if (!requestedIds.add(request.itemId())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "같은 항목을 두 번 지정할 수 없습니다.");
            }
        }

        musicListItemRepository.deleteAll(current.stream()
                .filter(item -> !requestedIds.contains(item.getId()))
                .toList());

        int position = 1;
        for (MusicListItemUpdateRequestDto request : requests) {
            currentById.get(request.itemId()).moveTo(position++, MusicListNotes.normalize(request.note()));
        }
        list.changeItemCount(requests.size());
        musicListItemRepository.flush();

        return toItemResponses(requests.stream().map(request -> currentById.get(request.itemId())).toList());
    }

    // 리스트 행을 잠가 동시 요청이 좋아요 수를 덮어쓰지 않게 함
    @Transactional
    public MusicListLikeResponseDto toggleLike(Long listId, Long userId) {
        User user = userRepository.getReferenceById(userId);
        MusicList list = musicListRepository.findByIdForUpdate(listId)
                .filter(found -> found.isVisibleTo(userId))
                .orElseThrow(this::notFound);

        Optional<MusicListLike> existing = musicListLikeRepository.findByUserAndList(user, list);
        boolean liked;
        if (existing.isPresent()) {
            musicListLikeRepository.delete(existing.get());
            list.decreaseLikeCount();
            notificationService.cancelListLike(listId, userId);
            liked = false;
        } else {
            musicListLikeRepository.save(new MusicListLike(user, list));
            list.increaseLikeCount();
            notificationService.notifyListLike(list, userId);
            liked = true;
        }
        return new MusicListLikeResponseDto(liked, list.getLikeCount());
    }

    // 새로 고정할 때만 개수 확인. 이미 고정된 리스트를 다시 저장하는 것은 막지 않음
    private void applyPinned(MusicList list, Long userId, Boolean pinned) {
        if (pinned == null) {
            return;
        }
        if (pinned && !list.isPinned() && musicListRepository.countPinnedByOwner(userId) >= MusicList.MAX_PINNED) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "프로필에는 리스트를 최대 " + MusicList.MAX_PINNED + "개까지 고정할 수 있습니다.");
        }
        list.changePinned(pinned);
    }

    private MusicList lockOwnedList(Long listId, Long userId) {
        MusicList list = musicListRepository.findByIdForUpdate(listId).orElseThrow(this::notFound);
        if (!list.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "리스트 작성자만 수정하거나 삭제할 수 있습니다.");
        }
        return list;
    }

    private Set<Long> findContainingListIds(List<MusicList> lists, ReviewTargetType type, Long itunesId) {
        if (type == null || lists.isEmpty()) {
            return Set.of();
        }
        List<Long> listIds = lists.stream().map(MusicList::getId).toList();
        Optional<List<Long>> containing = switch (type) {
            case SONG -> songRepository.findByItunesTrackId(itunesId)
                    .map(song -> musicListItemRepository.findListIdsContainingSong(listIds, song.getId()));
            case ALBUM -> albumRepository.findByItunesCollectionId(itunesId)
                    .map(album -> musicListItemRepository.findListIdsContainingAlbum(listIds, album.getId()));
            case ARTIST -> artistRepository.findByItunesArtistId(itunesId)
                    .map(artist -> musicListItemRepository.findListIdsContainingArtist(listIds, artist.getId()));
        };
        return containing.map(Set::copyOf).orElse(Set.of());
    }

    private List<MusicListItemResponseDto> toItemResponses(List<MusicListItem> items) {
        return items.stream()
                .map(item -> MusicListItemResponseDto.from(item, artistMedia.image(item.getArtist())))
                .toList();
    }

    private Page<MusicListSummaryResponseDto> toSummaryPage(Page<MusicList> lists) {
        List<MusicListSummaryResponseDto> summaries = summaryAssembler.toSummaries(lists.getContent());
        return new PageImpl<>(summaries, lists.getPageable(), lists.getTotalElements());
    }

    private Pageable pageOf(int page, int size, Sort sort) {
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        return PageRequest.of(Math.max(page, 0), pageSize, sort);
    }

    // %·_·\는 글자 그대로 찾음
    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private int relatedSizeOf(int size) {
        return size < 1 ? DEFAULT_RELATED_SIZE : Math.min(size, MAX_RELATED_SIZE);
    }

    private String normalizeDescription(String description) {
        if (description == null) {
            return null;
        }
        String trimmed = description.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE);
    }
}
