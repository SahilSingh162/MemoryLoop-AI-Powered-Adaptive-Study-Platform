package com.memoryloop.controller;

import com.memoryloop.service.PDFService;
import com.memoryloop.service.MaterialFiles;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.ResponseEntity;
import org.springframework.beans.factory.annotation.Value;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

import java.io.IOException;
import java.util.UUID;
import java.util.List;
import java.util.Map;
import java.util.Locale;

@RestController
@RequestMapping("/subjects/{subjectId}/materials")
public class MaterialController {

    private final JdbcTemplate jdbcTemplate;
    private final MaterialFiles files;
    private final PDFService pdfService;

    @Value("${app.upload.dir}")
    private String uploadDir;

    public MaterialController(
        JdbcTemplate jdbcTemplate,
        PDFService pdfService, MaterialFiles files
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.pdfService = pdfService;
        this.files = files;
    }

    private boolean ownsSubject(Long subjectId, Long userId) {

        Integer count = jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*)
            FROM subjects
            WHERE id = ? AND user_id = ?
            """,
            Integer.class,
            subjectId,
            userId
        );

        return count != null && count > 0;
    }

    @PostMapping
    public ResponseEntity<?> uploadMaterial(
        @PathVariable Long subjectId,
        @RequestParam("file") MultipartFile file,
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        if (!ownsSubject(subjectId, userId)) {

            return ResponseEntity.status(404).body(
                Map.of("detail", "Subject not found")
            );
        }

        if (file.isEmpty()) {

            return ResponseEntity.badRequest().body(
                Map.of("detail", "Please select a PDF file")
            );
        }

        String fileName = file.getOriginalFilename();

        if (fileName == null) {

            return ResponseEntity.badRequest().body(
                Map.of("detail", "Invalid file name")
            );
        }

        fileName = fileName.replace('\\', '/');

        fileName = fileName.substring(
            fileName.lastIndexOf('/') + 1
        );

        if (!fileName.toLowerCase(Locale.ROOT).endsWith(".pdf")
            || fileName.length() > 255) {

            return ResponseEntity.badRequest().body(
                Map.of("detail", "Only valid PDF files are allowed")
            );
        }

        if (file.getSize() > 10 * 1024 * 1024) {

            return ResponseEntity.status(413).body(
                Map.of("detail", "File size must not exceed 10 MB")
            );
        }

        byte[] fileBytes;
        String extractedText;

        try {

            fileBytes = file.getBytes();

            extractedText = pdfService.extractText(fileBytes);

        } catch (IOException e) {

            return ResponseEntity.badRequest().body(
                Map.of("detail",
                    "Unable to read the PDF. It may be damaged or encrypted.")
            );
        }

        if (extractedText.isBlank()) {

            return ResponseEntity.status(422).body(
                Map.of("detail",
                    "No readable text found. Please upload a text-based PDF.")
            );
        }

        String storedFileName = UUID.randomUUID() + ".pdf";

        Path filePath = Path.of(uploadDir).resolve(storedFileName);

        try {

            Files.createDirectories(Path.of(uploadDir));

            Files.write(
                filePath,
                fileBytes,
                StandardOpenOption.CREATE_NEW
            );

        } catch (IOException e) {
            if (!(e instanceof java.nio.file.FileAlreadyExistsException)) {
                files.removeIncompleteUpload(filePath);
            }

            return ResponseEntity.internalServerError().body(
                Map.of("detail", "Unable to save the PDF")
            );
        }

        try {

            List<Long> materialIds = jdbcTemplate.queryForList(
                """
                WITH owned_subject AS (
                    UPDATE subjects
                    SET content_version = content_version + 1, topic_extraction_signature = NULL
                    WHERE id = ? AND user_id = ?
                    RETURNING id
                )

                INSERT INTO study_materials
                (
                    subject_id,
                    file_name,
                    file_path,
                    extracted_text,
                    extraction_status
                )

                SELECT id, ?, ?, ?, 'EXTRACTED'
                FROM owned_subject

                RETURNING id
                """,
                Long.class,
                subjectId,
                userId,
                fileName,
                filePath.toString(),
                extractedText
            );

            if (materialIds.isEmpty()) {

                Files.deleteIfExists(filePath);

                return ResponseEntity.status(404).body(
                    Map.of("detail", "Subject not found")
                );
            }

            return ResponseEntity.status(201).body(
                Map.of(
                    "message", "PDF uploaded successfully",
                    "material_id", materialIds.get(0),
                    "file_name", fileName,
                    "extracted_characters", extractedText.length()
                )
            );

        } catch (RuntimeException | IOException e) {

            try {
                Files.deleteIfExists(filePath);
            } catch (IOException ignored) {
                System.err.println("Uploaded file cleanup failed");
            }

            return ResponseEntity.internalServerError().body(
                Map.of("detail", "Unable to save study material")
            );
        }
    }

    @GetMapping
    public ResponseEntity<?> getMaterials(
        @PathVariable Long subjectId,
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        if (!ownsSubject(subjectId, userId)) {

            return ResponseEntity.status(404).body(
                Map.of("detail", "Subject not found")
            );
        }

        List<Map<String, Object>> materials =
            jdbcTemplate.queryForList(
                """
                SELECT m.id, m.file_name,
                       m.extraction_status, m.uploaded_at
                FROM study_materials m
                JOIN subjects s ON m.subject_id = s.id
                WHERE m.subject_id = ? AND s.user_id = ?
                ORDER BY m.uploaded_at DESC
                """,
                subjectId,
                userId
            );

        return ResponseEntity.ok(materials);
    }

    @GetMapping("/{materialId}")
    public ResponseEntity<?> getMaterial(
        @PathVariable Long subjectId,
        @PathVariable Long materialId,
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        List<Map<String, Object>> materials =
            jdbcTemplate.queryForList(
                """
                SELECT m.id, m.file_name,
                       m.extracted_text,
                       m.extraction_status,
                       m.uploaded_at
                FROM study_materials m
                JOIN subjects s ON m.subject_id = s.id
                WHERE m.id = ?
                AND m.subject_id = ?
                AND s.user_id = ?
                """,
                materialId,
                subjectId,
                userId
            );

        if (materials.isEmpty()) {

            return ResponseEntity.status(404).body(
                Map.of("detail", "Study material not found")
            );
        }

        return ResponseEntity.ok(materials.get(0));
    }

    @DeleteMapping("/{materialId}")
    public Map<String,Object> remove(@PathVariable Long subjectId, @PathVariable Long materialId,
                                     Authentication auth) {
        return files.delete((Long) auth.getPrincipal(), subjectId, materialId);
    }
}
