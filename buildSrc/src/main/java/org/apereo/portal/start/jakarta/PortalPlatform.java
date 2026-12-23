package org.apereo.portal.start.jakarta;

/** Which Servlet API the portal of a build runs on: {@code javax.servlet} or {@code jakarta.servlet}. */
public final class PortalPlatform {

    private PortalPlatform() {}

    /**
     * Whether the build deploys the portlet WARs transformed to {@code jakarta.servlet}, with
     * uPortal's own portlet API, for a uPortal that runs on it.
     *
     * @param jakartaTransform the value of the Gradle property {@code jakartaTransform}, or null
     *     when it isn't set. {@code -PjakartaTransform} without a value gives an empty text.
     */
    public static boolean isJakarta(Object jakartaTransform) {
        return jakartaTransform != null && !"false".equals(jakartaTransform.toString().trim());
    }
}
