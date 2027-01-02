package br.com.suirifamilia.app

import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ActivityHostTest {
    private fun pages(view: View): List<WebView> = when (view) {
        is WebView -> listOf(view)
        is ViewGroup -> (0 until view.childCount).flatMap { pages(view.getChildAt(it)) }
        else -> emptyList()
    }

    @Test fun startupPreservesOneWebSession() {
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup()
        try {
            shadowOf(Looper.getMainLooper()).idle()
            val root = activity.get().window.decorView
            val page = pages(root).single()
            assertTrue(page.settings.javaScriptEnabled)
            assertFalse(page.settings.allowFileAccess)
            assertTrue(page.settings.userAgentString.contains("SuiriRotinaNativa/1"))
            activity.pause().stop().restart().start().resume()
            shadowOf(Looper.getMainLooper()).idle()
            assertSame(page, pages(root).single())
        } finally {
            activity.pause().stop().destroy()
        }
    }
}
