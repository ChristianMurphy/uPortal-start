package org.apereo.portal.start.jakarta;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.logging.Handler;
import java.util.logging.Level;
import java.util.logging.LogRecord;
import java.util.logging.Logger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.apache.tomcat.jakartaee.Migration;

/**
 * Transforms one WAR from javax to jakarta with Tomcat's Jakarta EE migration tool and the
 * {@link NarrowProfile}, then reads the input and the output again to report what changed and what
 * did not.
 *
 * <p>The report does not trust the tool's log.  It compares every entry of the two WARs, nested
 * jars included, and looks in the output for javax names that the profile should have renamed.  A
 * jar that still has them is a failure unless an exclude names it.  It also lists what needs a
 * person to look at it:  jars from uPortal, jars that bundle an API Tomcat or the portal provides,
 * and the other javax APIs a WAR uses, which stay javax.
 */
public final class WarTransform {

    /** The javax names the profile renames, as they appear in class files and in text. */
    static final Pattern RENAMED =
            Pattern.compile("javax[/.](servlet|el|websocket|security[/.]auth[/.]message)(?![A-Za-z0-9_])");

    /** Other Java EE APIs:  the profile leaves them javax, and the report counts their uses. */
    private static final Pattern OTHER_EE = Pattern.compile(
            "javax[/.](annotation|activation|batch|ejb|enterprise|faces|inject|jms|json|mail|persistence"
                    + "|resource|transaction|validation|ws[/.]rs|xml[/.]bind|xml[/.]ws|xml[/.]soap)(?![A-Za-z0-9_])");

    private static final NarrowProfile PROFILE = new NarrowProfile();

    private static final List<String> ARCHIVES = List.of(".jar", ".war", ".zip", ".ear");

    /**
     * One exclude, and why.  {@code jar.jar} is a glob on a jar's file name:  the tool copies that
     * jar unchanged.  {@code jar.jar!/entry} also has a glob on an entry in it:  the tool transforms
     * the jar, and the report accepts that the entry still has a javax name, such as in a comment.
     */
    public static final class Exclude {
        public final String glob;
        public final String reason;
        final String jarGlob;
        final String entryGlob;

        public Exclude(String glob, String reason) {
            this.glob = glob;
            this.reason = reason;
            int bang = glob.indexOf("!/");
            this.jarGlob = bang < 0 ? glob : glob.substring(0, bang);
            this.entryGlob = bang < 0 ? null : glob.substring(bang + 2);
        }
    }

    /** What the transform did to one archive in the WAR ({@code WEB-INF/classes} counts as one). */
    public static final class Archive {
        public final String name;
        public int entries;
        public int changedClasses;
        public final List<String> changedFiles = new ArrayList<>();
        public final List<String> droppedFiles = new ArrayList<>();
        /** Output entries that still use a javax name the profile renames, with the first such name. */
        public final Map<String, String> leftovers = new TreeMap<>();
        /** Leftovers that an exclude accepts, with its reason. */
        public final Map<String, String> accepted = new TreeMap<>();
        /** Other javax EE packages used, with the number of entries that use each. */
        public final Map<String, Integer> otherEe = new TreeMap<>();
        public String excludedBy;
        public String mavenId;
        public boolean bundlesTomcatApi;
        public boolean bundlesPortletApi;

        Archive(String name) {
            this.name = name;
        }

        public boolean changed() {
            return changedClasses > 0 || !changedFiles.isEmpty() || !droppedFiles.isEmpty();
        }

        /** By its Maven coordinates, or by its name:  uPortal's Gradle build writes no pom.properties. */
        public boolean fromUPortal() {
            if (mavenId != null) {
                return mavenId.startsWith("org.jasig.portal:") || mavenId.startsWith("org.apereo.portal:");
            }
            return fileName(name).toLowerCase().startsWith("uportal-");
        }
    }

    /** The outcome for one WAR. */
    public static final class Result {
        public final Map<String, Archive> archives = new TreeMap<>();
        public final List<String> toolWarnings = new ArrayList<>();
        public final List<Exclude> excludes = new ArrayList<>();
        public final List<String> unusedExcludes = new ArrayList<>();

        /** Archives that still use renamed javax names and are not excluded. */
        public List<Archive> notTransformed() {
            List<Archive> out = new ArrayList<>();
            for (Archive a : archives.values()) {
                if (a.excludedBy == null && !a.leftovers.isEmpty()) {
                    out.add(a);
                }
            }
            return out;
        }
    }

    private final List<Exclude> excludes;

    public WarTransform(List<Exclude> excludes) {
        this.excludes = List.copyOf(excludes);
    }

    /** Transforms {@code source} into {@code destination} and reports on the result. */
    public Result run(File source, File destination) throws IOException {
        Result result = new Result();
        result.excludes.addAll(excludes);
        Files.createDirectories(destination.toPath().toAbsolutePath().getParent());
        Files.deleteIfExists(destination.toPath());

        Migration migration = new Migration();
        migration.setEESpecProfile(PROFILE);
        // The tool's default excludes are jars known to have no Java EE references (bcprov, asm,
        // jackson-core and others).  They are copied unchanged, which keeps their signatures.
        migration.setEnableDefaultExcludes(true);
        for (Exclude e : excludes) {
            if (e.entryGlob == null) {
                migration.addExclude(e.jarGlob);
            }
        }
        migration.setSource(source);
        migration.setDestination(destination);

        Logger toolLog = Logger.getLogger("org.apache.tomcat.jakartaee");
        Level oldLevel = toolLog.getLevel();
        Handler capture = new Handler() {
            @Override
            public void publish(LogRecord record) {
                if (record.getLevel().intValue() >= Level.WARNING.intValue()) {
                    String message = record.getMessage();
                    if (record.getThrown() != null) {
                        message += ":  " + record.getThrown();
                    }
                    synchronized (result.toolWarnings) {
                        result.toolWarnings.add(record.getLevel() + " " + message);
                    }
                }
            }

            @Override
            public void flush() {}

            @Override
            public void close() {}
        };
        toolLog.addHandler(capture);
        toolLog.setLevel(Level.INFO);
        try {
            migration.execute();
        } finally {
            toolLog.removeHandler(capture);
            toolLog.setLevel(oldLevel);
        }

        inspect(source, destination, result);
        return result;
    }

    /**
     * Compares a WAR with its transformed copy, from this tool or any other, and fills in the
     * result:  what changed, what still uses renamed javax names, what the excludes matched.
     */
    public static Result inspect(File source, File destination, List<Exclude> excludes) throws IOException {
        Result result = new Result();
        result.excludes.addAll(excludes);
        inspect(source, destination, result);
        return result;
    }

    private static void inspect(File source, File destination, Result result) throws IOException {
        Map<String, Map<String, String>> before = new TreeMap<>();
        Map<String, Map<String, String>> after = new TreeMap<>();
        try (InputStream in = Files.newInputStream(source.toPath())) {
            index(in, "", before, null);
        }
        try (InputStream in = Files.newInputStream(destination.toPath())) {
            index(in, "", after, result);
        }
        for (Map.Entry<String, Map<String, String>> e : before.entrySet()) {
            Archive archive = result.archives.computeIfAbsent(e.getKey(), Archive::new);
            Map<String, String> out = after.getOrDefault(e.getKey(), Collections.emptyMap());
            for (Map.Entry<String, String> entry : e.getValue().entrySet()) {
                String hash = out.get(entry.getKey());
                if (hash == null) {
                    // The tool also renames the entries of renamed packages:  javax/servlet/X.class
                    hash = out.get(PROFILE.convert(entry.getKey()));
                }
                if (hash == null) {
                    archive.droppedFiles.add(entry.getKey());
                } else if (!hash.equals(entry.getValue())) {
                    if (entry.getKey().endsWith(".class")) {
                        archive.changedClasses++;
                    } else {
                        archive.changedFiles.add(entry.getKey());
                    }
                }
            }
        }
        for (Exclude e : result.excludes) {
            Pattern glob = glob(e.jarGlob);
            boolean used = false;
            for (Archive a : result.archives.values()) {
                if (!glob.matcher(fileName(a.name)).matches()) {
                    continue;
                }
                if (e.entryGlob == null) {
                    a.excludedBy = e.glob + " (" + e.reason + ")";
                    used = true;
                    continue;
                }
                Pattern entry = glob(e.entryGlob);
                for (String name : new ArrayList<>(a.leftovers.keySet())) {
                    if (entry.matcher(name).matches()) {
                        a.leftovers.remove(name);
                        a.accepted.put(name, e.reason);
                        used = true;
                    }
                }
            }
            if (!used) {
                result.unusedExcludes.add(e.glob);
            }
        }
    }

    /**
     * Records a hash of every entry, by archive.  Entries directly in the WAR count as the WAR's
     * own archive, "/";  WEB-INF/classes as "WEB-INF/classes";  each nested jar under its path.
     * With a result, it also scans the entries for javax names.
     */
    private static void index(InputStream in, String archivePath, Map<String, Map<String, String>> into, Result result)
            throws IOException {
        ZipInputStream zip = new ZipInputStream(in);
        ZipEntry entry;
        while ((entry = zip.getNextEntry()) != null) {
            if (entry.isDirectory()) {
                continue;
            }
            String name = entry.getName();
            byte[] bytes = zip.readAllBytes();
            if (isArchive(name)) {
                String nested = archivePath.isEmpty() ? name : archivePath + "!/" + name;
                into.computeIfAbsent(nested, k -> new TreeMap<>());
                index(new ByteArrayInputStream(bytes), nested, into, result);
                continue;
            }
            String owner = archivePath;
            String key = name;
            if (archivePath.isEmpty()) {
                owner = name.startsWith("WEB-INF/classes/") ? "WEB-INF/classes" : "/";
            }
            into.computeIfAbsent(owner, k -> new TreeMap<>()).put(key, sha256(bytes));
            if (result != null) {
                scanEntry(result.archives.computeIfAbsent(owner, Archive::new), name, bytes);
            }
        }
    }

    private static void scanEntry(Archive archive, String name, byte[] bytes) {
        archive.entries++;
        if (name.startsWith("META-INF/maven/") && name.endsWith("/pom.properties") && archive.mavenId == null) {
            Properties p = new Properties();
            try {
                p.load(new ByteArrayInputStream(bytes));
                archive.mavenId = p.getProperty("groupId") + ":" + p.getProperty("artifactId") + ":"
                        + p.getProperty("version");
            } catch (IOException ignored) {
                // Not a properties file after all
            }
        }
        // A jar that carries the API classes themselves
        if (name.matches("(jakarta|javax)/(servlet|el|websocket)/[^/]+\\.class")) {
            archive.bundlesTomcatApi = true;
        }
        if (name.startsWith("javax/portlet/") && name.endsWith(".class")) {
            archive.bundlesPortletApi = true;
        }
        if (!readAtRunTime(name)) {
            return;
        }
        String text = withoutComments(name, new String(bytes, StandardCharsets.ISO_8859_1));
        Matcher m = RENAMED.matcher(text);
        if (m.find()) {
            archive.leftovers.put(name, m.group());
        }
        Matcher other = OTHER_EE.matcher(text);
        TreeSet<String> seen = new TreeSet<>();
        while (other.find()) {
            seen.add("javax." + other.group(1).replace('/', '.'));
        }
        for (String pkg : seen) {
            archive.otherEe.merge(pkg, 1, Integer::sum);
        }
    }

    private static boolean isArchive(String name) {
        String lower = name.toLowerCase();
        return ARCHIVES.stream().anyMatch(lower::endsWith);
    }

    /**
     * The entries a webapp reads when it runs:  classes (and class files under other extensions,
     * such as Ehcache's {@code .class_terracotta}), JSPs, tag files, TLDs, XML, properties and
     * service files.  Documentation, schemas, DTDs, licences, Maven metadata and build listings
     * are not read, and a javax name left in them does no harm.
     */
    static boolean readAtRunTime(String name) {
        String lower = name.toLowerCase();
        if (lower.endsWith(".xsd") || lower.endsWith(".dtd") || lower.startsWith("meta-inf/maven/")) {
            return false;
        }
        return lower.endsWith(".class") || lower.contains(".class_") || lower.startsWith("meta-inf/services/")
                || lower.matches(".*\\.(jsp|jspf|jspx|tag|tagf|tagx|tld|xml|properties|groovy|ftl|vm)$");
    }

    /** The text without comments, for the formats that have them. */
    static String withoutComments(String name, String text) {
        String lower = name.toLowerCase();
        if (lower.endsWith(".properties") || lower.startsWith("meta-inf/services/")) {
            return text.replaceAll("(?m)^\\s*[#!].*$", "");
        }
        if (lower.matches(".*\\.(xml|tld|jsp|jspf|jspx|tag|tagf|tagx)$")) {
            return text.replaceAll("(?s)<!--.*?-->", "").replaceAll("(?s)<%--.*?--%>", "");
        }
        return text;
    }

    static String fileName(String archivePath) {
        int bang = archivePath.lastIndexOf("!/");
        String last = bang < 0 ? archivePath : archivePath.substring(bang + 2);
        return last.substring(last.lastIndexOf('/') + 1);
    }

    /** The tool's glob:  '*' and '?' only, case sensitive, on the file name. */
    public static Pattern glob(String glob) {
        StringBuilder re = new StringBuilder();
        for (char c : glob.toCharArray()) {
            if (c == '*') {
                re.append(".*");
            } else if (c == '?') {
                re.append('.');
            } else {
                re.append(Pattern.quote(String.valueOf(c)));
            }
        }
        return Pattern.compile(re.toString());
    }

    private static String sha256(byte[] bytes) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder s = new StringBuilder();
            for (byte b : d) {
                s.append(String.format("%02x", b));
            }
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The report, as text.  {@code name} is the webapp or file name it is about. */
    public static String report(String name, File source, File destination, Result r) {
        List<String> lines = new ArrayList<>();
        List<Archive> failed = r.notTransformed();
        lines.add("Jakarta transform of " + name + ":  " + source + " -> " + destination);
        lines.add("Tool:  Tomcat Jakarta EE migration tool " + Migration.class.getPackage().getImplementationVersion()
                + ", " + new NarrowProfile());
        lines.add("Result:  " + (failed.isEmpty() ? "transformed" : "NOT TRANSFORMED, " + failed.size()
                + " archive(s) still use renamed javax names") + ";  "
                + r.archives.values().stream().filter(Archive::changed).count() + " of " + r.archives.size()
                + " archives changed");
        lines.add("");
        for (Archive a : failed) {
            lines.add("NOT TRANSFORMED  " + a.name + "  (" + a.leftovers.size() + " entries, such as "
                    + a.leftovers.entrySet().iterator().next() + ")");
        }
        if (!r.toolWarnings.isEmpty()) {
            lines.add("Tool warnings:");
            r.toolWarnings.forEach(w -> lines.add("  " + w));
        }
        lines.add("Excludes:");
        if (r.excludes.isEmpty()) {
            lines.add("  none");
        }
        for (Exclude e : r.excludes) {
            lines.add("  " + e.glob + "  " + e.reason + (r.unusedExcludes.contains(e.glob) ? "  (UNUSED:  no such jar)" : ""));
        }
        lines.add("");
        lines.add("Needs a look:");
        int before = lines.size();
        for (Archive a : r.archives.values()) {
            if (a.fromUPortal()) {
                lines.add("  " + a.name + "  from uPortal" + (a.mavenId == null ? "" : " (" + a.mavenId + ")")
                        + ":  moves to Jakarta with uPortal, not here");
            }
            if (a.bundlesTomcatApi) {
                lines.add("  " + a.name + "  bundles Servlet, EL or WebSocket API classes, which Tomcat provides:  remove it from the WAR");
            }
            if (a.bundlesPortletApi) {
                lines.add("  " + a.name + "  bundles javax.portlet classes, which the portal provides in shared/lib:  remove it from the WAR");
            }
            if (a.excludedBy != null && !a.leftovers.isEmpty()) {
                lines.add("  " + a.name + "  excluded and still uses javax names Tomcat no longer provides (" + a.leftovers.size()
                        + " entries):  it must never be loaded");
            }
            if (!a.accepted.isEmpty()) {
                lines.add("  " + a.name + "  " + a.accepted.size() + " entries still have javax names, such as "
                        + a.accepted.keySet().iterator().next() + ", accepted:  " + new TreeSet<>(a.accepted.values()));
            }
            if (!a.droppedFiles.isEmpty()) {
                lines.add("  " + a.name + "  dropped:  " + a.droppedFiles);
            }
        }
        if (lines.size() == before) {
            lines.add("  nothing");
        }
        lines.add("");
        lines.add("Archives (C = classes changed, F = other files changed, other javax APIs left as they are):");
        for (Archive a : r.archives.values()) {
            StringBuilder s = new StringBuilder("  ");
            s.append(a.excludedBy != null ? "excluded  " : a.changed() ? "changed   " : "unchanged ");
            s.append(a.name).append("  ").append(a.entries).append(" entries");
            if (a.changed()) {
                s.append(", C ").append(a.changedClasses).append(", F ").append(a.changedFiles.size());
            }
            if (!a.otherEe.isEmpty()) {
                s.append(", ").append(a.otherEe);
            }
            lines.add(s.toString());
        }
        lines.add("");
        lines.add("Other files changed (descriptors, TLDs, JSPs, service files, properties):");
        Map<String, List<String>> files = new LinkedHashMap<>();
        for (Archive a : r.archives.values()) {
            if (!a.changedFiles.isEmpty()) {
                files.put(a.name, a.changedFiles);
            }
        }
        if (files.isEmpty()) {
            lines.add("  none");
        }
        files.forEach((archive, list) -> list.forEach(f -> lines.add("  " + archive + "  " + f)));
        return String.join("\n", lines) + "\n";
    }
}
