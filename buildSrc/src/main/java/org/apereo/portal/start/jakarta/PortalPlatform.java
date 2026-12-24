package org.apereo.portal.start.jakarta;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Which Servlet API the portal of a build runs on: {@code jakarta.servlet} on Tomcat 10.1, or {@code
 * javax.servlet} on Tomcat 9 for a released uPortal 5.
 */
public final class PortalPlatform {

    /** A version of uPortal 5: its minor and patch numbers, and what follows them. */
    private static final Pattern UPORTAL_5 = Pattern.compile("5\\.(\\d+)(?:\\.(\\d+))?(.*)");

    private static final Pattern TOMCAT = Pattern.compile("(\\d+)\\.(\\d+)\\..*");

    private PortalPlatform() {}

    /**
     * Whether the build deploys the portlet WARs transformed to {@code jakarta.servlet}, with
     * uPortal's own portlet API, for a uPortal that runs on it.
     *
     * @param uPortalVersion the uPortal that the build deploys
     * @param jakartaTransform the value of the Gradle property {@code jakartaTransform}, which
     *     overrides the choice by version, or null when it isn't set. {@code -PjakartaTransform}
     *     without a value gives an empty text and turns it on.
     */
    public static boolean isJakarta(String uPortalVersion, Object jakartaTransform) {
        if (jakartaTransform != null) {
            return !"false".equals(jakartaTransform.toString().trim());
        }
        return !isUPortal5(uPortalVersion.trim());
    }

    /**
     * A release of uPortal 5, such as 5.17.9, or a site's own build of one, such as 5.17.9-uni1. The
     * 6.0 branch builds 5.17.10-SNAPSHOT, so a suffix counts only up to 5.17.9.
     */
    private static boolean isUPortal5(String version) {
        final Matcher matcher = UPORTAL_5.matcher(version);
        if (!matcher.matches()) {
            return false;
        }
        final int minor = Integer.parseInt(matcher.group(1));
        final int patch = matcher.group(2) == null ? 0 : Integer.parseInt(matcher.group(2));
        return matcher.group(3).isEmpty() || minor < 17 || minor == 17 && patch <= 9;
    }

    /**
     * The Tomcat to install.
     *
     * @param tomcatVersion the Tomcat for a uPortal on {@code jakarta.servlet}
     * @param javaxTomcatVersion the Tomcat for a uPortal on {@code javax.servlet}
     * @throws IllegalArgumentException when the chosen Tomcat has the other Servlet API
     */
    public static String tomcatVersion(
            boolean jakarta, String tomcatVersion, String javaxTomcatVersion) {
        final String version = jakarta ? tomcatVersion : javaxTomcatVersion;
        final Matcher numbers = TOMCAT.matcher(version);
        if (!numbers.matches()) {
            throw new IllegalArgumentException("Not a Tomcat version: " + version);
        }
        final int major = Integer.parseInt(numbers.group(1));
        // Tomcat 10.0 has jakarta.servlet 5, and uPortal 6 needs 6
        final boolean right =
                jakarta
                        ? major > 10 || major == 10 && Integer.parseInt(numbers.group(2)) >= 1
                        : major < 10;
        if (!right) {
            throw new IllegalArgumentException(
                    jakarta
                            ? "This uPortal needs Tomcat 10.1, which has jakarta.servlet 6, and"
                                    + " tomcatVersion is "
                                    + version
                                    + ". Take tomcatVersion from gradle.properties.example."
                            : "A released uPortal 5 needs Tomcat 9, which has javax.servlet, and"
                                    + " javaxTomcatVersion is "
                                    + version
                                    + ".");
        }
        return version;
    }
}
