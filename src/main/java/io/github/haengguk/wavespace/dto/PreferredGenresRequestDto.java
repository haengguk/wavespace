package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
@NoArgsConstructor
public class PreferredGenresRequestDto {

    @NotNull
    private List<String> genres;
}
