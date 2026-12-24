package org.apereo.portal.start.jakarta;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class PortalPlatformTest {

    @Test
    void onlyAReleasedUPortal5RunsOnJavax() {
        assertFalse(PortalPlatform.isJakarta("5.17.9", null));
        assertFalse(PortalPlatform.isJakarta("5.8.1", null));
        // What the 6.0 branch builds
        assertTrue(PortalPlatform.isJakarta("5.17.10-SNAPSHOT", null));
        assertTrue(PortalPlatform.isJakarta("6.0.0-SNAPSHOT", null));
        assertTrue(PortalPlatform.isJakarta("6.0.0", null));
        assertTrue(PortalPlatform.isJakarta("15.1.0", null));
        // A plain number is a release of uPortal 5, whatever it is
        assertFalse(PortalPlatform.isJakarta("5.17.10", null));
    }

    @Test
    void aSitesOwnBuildOfUPortal5RunsOnJavax() {
        assertFalse(PortalPlatform.isJakarta("5.17.9-uni1", null));
        assertFalse(PortalPlatform.isJakarta("5.17.9.uni1", null));
        assertFalse(PortalPlatform.isJakarta("5.16.1-SNAPSHOT", null));
        // Can't be told from the 6.0 branch's version:  -PjakartaTransform=false says so
        assertTrue(PortalPlatform.isJakarta("5.17.10-uni1", null));
        assertFalse(PortalPlatform.isJakarta("5.17.10-uni1", "false"));
    }

    @Test
    void thePropertyOverridesTheVersion() {
        assertTrue(PortalPlatform.isJakarta("5.17.9", ""));
        assertTrue(PortalPlatform.isJakarta("5.17.9", "true"));
        assertFalse(PortalPlatform.isJakarta("6.0.0", "false"));
    }

    @Test
    void eachPlatformHasItsOwnTomcat() {
        assertEquals("10.1.63", PortalPlatform.tomcatVersion(true, "10.1.63", "9.0.122"));
        assertEquals("9.0.122", PortalPlatform.tomcatVersion(false, "10.1.63", "9.0.122"));
    }

    @Test
    void refusesATomcatWithTheOtherServletApi() {
        // A gradle.properties from before the switch
        final IllegalArgumentException old =
                assertThrows(
                        IllegalArgumentException.class,
                        () -> PortalPlatform.tomcatVersion(true, "9.0.122", "9.0.122"));
        assertTrue(old.getMessage().contains("tomcatVersion is 9.0.122"), old.getMessage());
        assertThrows(
                IllegalArgumentException.class,
                () -> PortalPlatform.tomcatVersion(false, "10.1.63", "10.1.63"));
        // jakarta.servlet 5
        assertThrows(
                IllegalArgumentException.class,
                () -> PortalPlatform.tomcatVersion(true, "10.0.27", "9.0.122"));
        assertEquals("11.0.26", PortalPlatform.tomcatVersion(true, "11.0.26", "9.0.122"));
        // uPortal-start's master
        assertThrows(
                IllegalArgumentException.class,
                () -> PortalPlatform.tomcatVersion(true, "8.5.100", "9.0.122"));
    }
}
