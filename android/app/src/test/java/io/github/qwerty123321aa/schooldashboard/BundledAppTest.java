package io.github.qwerty123321aa.schooldashboard;

import static org.junit.Assert.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.Test;

public class BundledAppTest {
    private final Path assets = Paths.get("src/main/assets");
    private final Path web = assets.resolve("public");

    private String readText(Path path) throws Exception {
        return new String(Files.readAllBytes(path), StandardCharsets.UTF_8);
    }

    @Test
    public void opensLocalApplicationWithoutDevelopmentServer() throws Exception {
        String config = readText(assets.resolve("capacitor.config.json"));
        assertTrue(config.contains("io.github.qwerty123321aa.schooldashboard"));
        assertFalse(config.contains("\"server\""));
        String index = readText(web.resolve("index.html"));
        Matcher scripts = Pattern.compile("<script[^>]* src=\"([^\"]+)\"").matcher(index);
        int count = 0;
        while (scripts.find()) {
            String name = scripts.group(1);
            assertTrue(name, name.startsWith("./"));
            assertTrue(name, Files.isRegularFile(web.resolve(name)));
            count++;
        }
        assertTrue("The Vite entry point should be included", count > 0);
    }

    @Test
    public void includesOfflineRecognitionResources() throws Exception {
        for (String file : new String[] {"rus.traineddata", "eng.traineddata", "worker.min.js", "tesseract-core-lstm.wasm.js"}) {
            assertTrue(file, Files.size(web.resolve("vendor/ocr").resolve(file)) > 0);
        }
    }
}
