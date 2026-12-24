package org.apereo.portal.start.jakarta;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Which Servlet API the portal of a build runs on: {@code jakarta.servlet} on Tomcat 10.1, or {@code
 * javax.servlet} on Tomcat 9 for a released uPortal 5.
 */
public final class PortalPlatform {

    /** A release of uPortal 5, such as 5.17.9. The 6.0 branch builds 5.17.10-SNAPSHOT. */
    private static final Pattern RELEASED_5 = Pattern.compile("5(\\.\\d+)+");

    private static final Pattern MAJOR = Pattern.compile("(\\d+)\\..*");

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
        return !RELEASED_5.matcher(uPortalVersion.trim()).matches();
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
        final Matcher major = MAJOR.matcher(version);
        if (!major.matches()) {
            throw new IllegalArgumentException("Not a Tomcat version: " + version);
        }
        if (Integer.parseInt(major.group(1)) >= 10 != jakarta) {
            throw new IllegalArgumentException(
                    jakarta
                            ? "This uPortal needs Tomcat 10.1, which has jakarta.servlet, and"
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
