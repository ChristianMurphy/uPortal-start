package org.apereo.portal.start.jdk;

import java.io.IOException;
import java.nio.charset.Charset;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Checks the JDK that runs the portal (Tomcat, HSQLDB and the data import/export tools). It comes
 * from JAVA_HOME or the PATH and need not be the JDK that runs Gradle.
 */
public final class PortalJdk {

    private static final Pattern VERSION = Pattern.compile("version \"(\\d+)(?:\\.(\\d+))?");

    private PortalJdk() {}

    /** Returns the feature release in the output of {@code java -version}: 21 for "21.0.13". */
    static int parseFeatureRelease(String output) {
        final Matcher matcher = VERSION.matcher(output);
        if (!matcher.find()) {
            throw new IllegalStateException("No version in the output of java -version: " + output);
        }
        final int first = Integer.parseInt(matcher.group(1));
        // Java 8 and earlier say 1.8
        return first == 1 && matcher.group(2) != null
                ? Integer.parseInt(matcher.group(2))
                : first;
    }

    /** Starts {@code <java> -version} and returns its feature release. */
    public static int featureRelease(String java) {
        final String output;
        try {
            final Process process =
                    new ProcessBuilder(java, "-version").redirectErrorStream(true).start();
            process.getOutputStream().close();
            output = new String(process.getInputStream().readAllBytes(), Charset.defaultCharset());
            process.waitFor();
        } catch (IOException e) {
            throw new IllegalStateException(
                    "Cannot start " + java + ". Point JAVA_HOME at a JDK for the portal.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
        return parseFeatureRelease(output);
    }

    /** Returns null for a supported release, and otherwise the message that says what to change. */
    public static String problem(int featureRelease, List<Integer> supported, String java) {
        if (supported.contains(featureRelease)) {
            return null;
        }
        return "The portal can't run on Java "
                + featureRelease
                + " ("
                + java
                + "). Point JAVA_HOME at a JDK "
                + supported.get(0)
                + ". Supported versions: "
                + supported;
    }
}
