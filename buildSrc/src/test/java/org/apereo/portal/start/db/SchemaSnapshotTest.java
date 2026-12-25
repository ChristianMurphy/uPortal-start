package org.apereo.portal.start.db;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SchemaSnapshotTest {

    /** A migrated database has to equal a fresh one, apart from the copy tool's own table. */
    @Test
    void theCopyToolsTableIsLeftOut() throws Exception {
        try (Connection c = DriverManager.getConnection("jdbc:hsqldb:mem:snapshot", "SA", "");
                Statement st = c.createStatement()) {
            st.execute("CREATE TABLE UP_USER (USER_ID INTEGER PRIMARY KEY)");
            st.execute(
                    "CREATE TABLE UP_DB_MIGRATE (COPY_NAME VARCHAR(30) NOT NULL PRIMARY KEY,"
                            + " STARTED_AT VARCHAR(30) NOT NULL)");
            SchemaSnapshot snapshot = SchemaSnapshot.read(c, List.of());
            for (boolean normalized : new boolean[] {false, true}) {
                String text = String.join("\n", snapshot.render(normalized, Map.of()));
                assertTrue(text.contains("UP_USER"), text);
                assertFalse(text.contains("UP_DB_MIGRATE"), text);
            }
            st.execute("SHUTDOWN");
        }
    }
}
