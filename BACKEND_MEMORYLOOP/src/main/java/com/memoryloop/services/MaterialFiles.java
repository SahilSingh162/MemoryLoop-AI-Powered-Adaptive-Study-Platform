package com.memoryloop.service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.io.IOException;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MaterialFiles {
    private final JdbcTemplate db;
    private final TransactionTemplate transaction;
    private final Path root;

    public MaterialFiles(JdbcTemplate db, TransactionTemplate transaction,
                         @Value("${app.upload.dir}") String directory) {
        this.db = db;
        this.transaction = transaction;
        root = Path.of(directory).toAbsolutePath().normalize();
    }

    public Map<String,Object> delete(Long user, Long subject, Long material) {
        List<String> paths = transaction.execute(status -> {
            if (db.queryForList("SELECT id FROM subjects WHERE id=? AND user_id=? FOR UPDATE",
                    Long.class, subject, user).isEmpty()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found");
            }
            if (material == null) {
                var all = db.queryForList("SELECT file_path FROM study_materials WHERE subject_id=?",
                        String.class, subject);
                db.update("DELETE FROM subjects WHERE id=? AND user_id=?", subject, user);
                return all;
            }
            var one = db.queryForList("""
                    DELETE FROM study_materials WHERE subject_id=? AND id=? RETURNING file_path
                    """, String.class, subject, material);
            if (one.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "PDF not found");
            }
            db.update("""
                    UPDATE subjects SET content_version=content_version+1,
                        topic_extraction_signature=NULL WHERE id=?
                    """, subject);
            return one;
        });

        // The database has committed. Only remove files created by this application.
        int failed = 0;
        for (String path : paths) {
            if (!removePdf(path)) failed++;
        }
        String message = material == null ? "Subject deleted successfully" : "PDF removed";
        if (failed > 0) message += ". Check uploads manually. Files left on disk: " + failed;
        return Map.of("message", message, "cleanup_failures", failed);
    }

    public void removeIncompleteUpload(Path file) {
        if (!removePdf(file.toString())) System.err.println("Incomplete PDF cleanup failed");
    }

    boolean removePdf(String path) {
        try {
            Path file = Path.of(path).toAbsolutePath().normalize();
            if (!root.equals(file.getParent()) || Files.isSymbolicLink(root)
                    || !file.getFileName().toString().matches(
                    "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]pdf")) {
                return false;
            }
            Files.deleteIfExists(file);
            return true;
        } catch (IOException | IllegalArgumentException | SecurityException e) {
            return false;
        }
    }
}
