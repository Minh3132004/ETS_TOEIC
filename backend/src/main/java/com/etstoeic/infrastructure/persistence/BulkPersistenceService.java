package com.etstoeic.infrastructure.persistence;

import com.etstoeic.entity.UserVocab;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Statement;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.List;

/**
 * High-throughput JDBC batch operations bypassing Hibernate's GenerationType.IDENTITY
 * batching restriction on PostgreSQL.
 */
@Service
public class BulkPersistenceService {
    private static final Logger log = LoggerFactory.getLogger(BulkPersistenceService.class);

    public record AnswerUpsertRow(
            long questionId,
            int questionNumber,
            boolean updateSelected,
            String selectedAnswer,
            boolean updateFlagged,
            Boolean flagged,
            boolean updateNote,
            String note
    ) {}

    private static final String INSERT_USER_VOCAB_SQL = """
            INSERT INTO user_vocab (
                user_id, vocab_entry_id, word, part_of_speech, cefr_level,
                ipa_us, ipa_uk, meaning_vi, example_en, example_vi,
                collocations, synonyms, antonyms, word_family, toeic_tip,
                personal_note, repetitions, interval_days, ease_factor,
                next_review_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 2.5, ?, ?)
            ON CONFLICT (user_id, word) DO NOTHING
            """;

    private static final String UPSERT_ATTEMPT_ANSWER_SQL = """
            INSERT INTO attempt_answers (
                attempt_id, question_id, question_number, selected_answer, flagged, note
            ) VALUES (?, ?, ?, ?, COALESCE(?, FALSE), ?)
            ON CONFLICT (attempt_id, question_number) DO UPDATE SET
                selected_answer = CASE WHEN ? THEN EXCLUDED.selected_answer ELSE attempt_answers.selected_answer END,
                flagged         = CASE WHEN ? THEN EXCLUDED.flagged ELSE attempt_answers.flagged END,
                note            = CASE WHEN ? THEN EXCLUDED.note ELSE attempt_answers.note END
            """;

    private final JdbcTemplate jdbcTemplate;

    public BulkPersistenceService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public int batchInsertUserVocab(List<UserVocab> rows) {
        if (rows == null || rows.isEmpty()) {
            return 0;
        }
        Timestamp nowTs = Timestamp.from(Instant.now());
        int[][] results = jdbcTemplate.batchUpdate(INSERT_USER_VOCAB_SQL, rows, 200, (ps, uv) -> {
            ps.setLong(1, uv.getUserId());
            if (uv.getVocabEntryId() != null) {
                ps.setLong(2, uv.getVocabEntryId());
            } else {
                ps.setNull(2, Types.BIGINT);
            }
            ps.setString(3, uv.getWord());
            ps.setString(4, uv.getPartOfSpeech());
            ps.setString(5, uv.getCefrLevel());
            ps.setString(6, uv.getIpaUs());
            ps.setString(7, uv.getIpaUk());
            ps.setString(8, uv.getMeaningVi());
            ps.setString(9, uv.getExampleEn());
            ps.setString(10, uv.getExampleVi());
            ps.setString(11, uv.getCollocations());
            ps.setString(12, uv.getSynonyms());
            ps.setString(13, uv.getAntonyms());
            ps.setString(14, uv.getWordFamily());
            ps.setString(15, uv.getToeicTip());
            ps.setString(16, uv.getPersonalNote());
            ps.setTimestamp(17, nowTs);
            ps.setTimestamp(18, nowTs);
        });

        int inserted = 0;
        for (int[] batch : results) {
            for (int c : batch) {
                if (c > 0) {
                    inserted += c;
                } else if (c == Statement.SUCCESS_NO_INFO) {
                    inserted += 1;
                }
            }
        }
        return inserted;
    }

    public void batchUpsertAttemptAnswers(Long attemptId, List<AnswerUpsertRow> rows) {
        if (rows == null || rows.isEmpty()) {
            return;
        }
        jdbcTemplate.batchUpdate(UPSERT_ATTEMPT_ANSWER_SQL, rows, 100, (ps, row) -> {
            ps.setLong(1, attemptId);
            ps.setLong(2, row.questionId());
            ps.setInt(3, row.questionNumber());
            if (row.updateSelected() && row.selectedAnswer() != null) {
                ps.setString(4, row.selectedAnswer());
            } else {
                ps.setNull(4, Types.CHAR);
            }
            if (row.updateFlagged() && row.flagged() != null) {
                ps.setBoolean(5, row.flagged());
            } else {
                ps.setNull(5, Types.BOOLEAN);
            }
            if (row.updateNote() && row.note() != null) {
                ps.setString(6, row.note());
            } else {
                ps.setNull(6, Types.VARCHAR);
            }
            ps.setBoolean(7, row.updateSelected());
            ps.setBoolean(8, row.updateFlagged());
            ps.setBoolean(9, row.updateNote());
        });
    }

    public void refreshVocabMaterializedViews() {
        try {
            jdbcTemplate.execute("REFRESH MATERIALIZED VIEW CONCURRENTLY mv_vocab_by_year");
            jdbcTemplate.execute("REFRESH MATERIALIZED VIEW CONCURRENTLY mv_vocab_canonical");
            log.info("Refreshed dictionary materialized views concurrently.");
        } catch (Exception e) {
            log.warn("Failed to refresh dictionary materialized views: {}", e.getMessage());
        }
    }
}
