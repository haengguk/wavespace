package io.github.haengguk.wavespace.models;

// iTunes는 발매 형태 필드가 없어 앨범 이름 끝(' - Single', ' - EP')으로 구분
public enum RecordType {
    ALBUM,
    EP,
    SINGLE;

    public static RecordType fromCollectionName(String collectionName) {
        if (collectionName == null || collectionName.isBlank()) {
            return null;
        }
        String name = collectionName.strip();
        if (name.endsWith(" - Single")) {
            return SINGLE;
        }
        if (name.endsWith(" - EP")) {
            return EP;
        }
        return ALBUM;
    }
}
