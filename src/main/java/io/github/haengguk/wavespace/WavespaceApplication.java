package io.github.haengguk.wavespace;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.domain.EntityScan;

@SpringBootApplication
@EntityScan(basePackages = "io.github.haengguk.wavespace.models")
public class WavespaceApplication {

	public static void main(String[] args) {
		SpringApplication.run(WavespaceApplication.class, args);
	}
}
