package io.github.haengguk.wavespace.media;

import java.time.Instant;

public record StoredObject(String key, Instant lastModified) {
}
