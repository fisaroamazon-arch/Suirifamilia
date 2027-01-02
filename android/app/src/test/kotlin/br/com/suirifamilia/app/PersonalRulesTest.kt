package br.com.suirifamilia.app

import org.junit.Assert.*
import org.junit.Test

class PersonalRulesTest {
    private val host = "fisaroamazon-arch.github.io"
    private val root = "/Suirifamilia/"
    private val normal = DeviceState(65, false, 0, false, false, 8L shl 30, 2L shl 30, 10L shl 30)

    @Test fun restrictOriginToPersonalSite() {
        assertTrue(PersonalRules.site("https", host, -1, root))
        assertTrue(PersonalRules.site("https", host, 443, root + "index.html"))
        assertFalse(PersonalRules.site("http", host, -1, root))
        assertFalse(PersonalRules.site("https", "$host.invalid", -1, root))
        assertFalse(PersonalRules.site("https", host, 444, root))
        for (path in listOf(null, "/", "/SuirifamiliaX/", root + "../x", root + "\\x"))
            assertFalse(PersonalRules.site("https", host, 443, path))
    }

    @Test fun localAssetsHaveSpecificTypes() {
        assertEquals("text/html", PersonalRules.mime("index.html"))
        assertEquals("application/javascript", PersonalRules.mime("src/features/assistant/motor.js"))
        assertEquals("text/css", PersonalRules.mime("styles/exemplo.css"))
        for (path in listOf("../a.js", "a.js?x", "outro.html", "x.apk", "x%2fy.js"))
            assertNull(PersonalRules.mime(path))
    }

    @Test fun checkCallbackArguments() {
        assertTrue(PersonalRules.nonce.matches("ab09".repeat(16)))
        assertFalse(PersonalRules.nonce.matches("a".repeat(63)))
        assertFalse(PersonalRules.nonce.matches("z".repeat(64)))
        assertTrue(PersonalRules.oauthCode.matches("ABC-test_123"))
        assertFalse(PersonalRules.oauthCode.matches("ABC-test_123'"))
        assertFalse(PersonalRules.oauthCode.matches("a".repeat(257)))
    }

    @Test fun requireOwnProfileForPush() {
        assertTrue(PersonalRules.ownProfile("home:a:a"))
        for (profile in listOf("home:a:b", "home::", ":a:a", "home:a:a:b", "home"))
            assertFalse(PersonalRules.ownProfile(profile))
    }

    @Test fun requireCorrectExportHeader() {
        val pdf = "%PDF-1.4".toByteArray()
        val png = byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10)
        assertTrue(PersonalRules.validExport(pdf, false))
        assertTrue(PersonalRules.validExport(png, true))
        assertFalse(PersonalRules.validExport(pdf, true))
        assertFalse(PersonalRules.validExport(png, false))
        assertFalse(PersonalRules.validExport(png.copyOf(4), true))
        assertFalse(PersonalRules.validExport(byteArrayOf(), false))
    }

    @Test fun stopOnMemoryPressure() {
        val limit = 450L shl 20
        assertFalse(normal.copy(available = limit).policy(false).paused)
        assertTrue(normal.copy(available = limit - 1).policy(false).paused)
        assertTrue(normal.copy(lowMemory = true, charging = true).policy(false).paused)
    }

    @Test fun preserveBatteryHysteresis() {
        assertTrue(normal.copy(battery = 20).policy(false).economic)
        assertFalse(normal.copy(battery = 21).policy(false).economic)
        assertTrue(normal.copy(battery = 24).policy(true).economic)
        assertFalse(normal.copy(battery = 25).policy(true).economic)
        assertTrue(normal.copy(powerSave = true).policy(false).economic)
    }

    @Test fun criticalBatteryAndCharging() {
        assertTrue(normal.copy(battery = 5).policy(false).paused)
        assertFalse(normal.copy(battery = 6).policy(true).paused)
        for (state in listOf(normal.copy(battery = -1), normal.copy(battery = 3, charging = true)))
            assertEquals(normal.policy(false), state.policy(true))
    }

    @Test fun pauseTakesPrecedenceOverEconomy() {
        assertTrue(normal.copy(thermal = 2).policy(false).economic)
        assertTrue(normal.copy(thermal = 3, charging = true).policy(false).paused)
        val policy = normal.copy(battery = 4, thermal = 2, powerSave = true).policy(true)
        assertTrue(policy.paused)
        assertFalse(policy.economic)
    }
}
