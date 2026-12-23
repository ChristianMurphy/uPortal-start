package org.apereo.portal.start.jakarta;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class PortalPlatformTest {

    @Test
    void runsOnJavaxWithoutTheProperty() {
        assertFalse(PortalPlatform.isJakarta(null));
    }

    @Test
    void thePropertyTurnsJakartaOnAndOff() {
        assertTrue(PortalPlatform.isJakarta(""));
        assertTrue(PortalPlatform.isJakarta("true"));
        assertFalse(PortalPlatform.isJakarta("false"));
    }
}
