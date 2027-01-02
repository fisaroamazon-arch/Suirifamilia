package br.com.suirifamilia.app

import android.app.Dialog
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.view.View
import android.webkit.WebView
import android.widget.*
import org.json.*
import java.util.Locale
import kotlin.math.roundToInt

internal class NativePanels(
    private val owner: MainActivity,
    private val web: WebView,
    private val content: FrameLayout,
    private val locked: () -> Boolean
) {
    private var offline: LinearLayout? = null
    private var dialog: Dialog? = null
    private lateinit var rows: LinearLayout
    private var section = "missoes"
    private var request = 0
    private var voice: TextToSpeech? = null
    private var ready = false
    private var textToRead: String? = null
    private var tourId = 0

    private fun dp(n: Int) = (n * owner.resources.displayMetrics.density).roundToInt()
    private fun vertical() = LinearLayout(owner).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(16), dp(16), dp(16))
    }
    private fun label(value: String, size: Int) = TextView(owner).apply {
        text = value
        textSize = size.toFloat()
        setPadding(0, dp(8), 0, dp(8))
    }
    private fun action(value: String, work: () -> Unit) = Button(owner).apply {
        text = value
        isAllCaps = false
        minHeight = dp(48)
        setOnClickListener { work() }
    }

    fun lock(enabled: Boolean) {
        if (enabled) closeRoutine()
        offline?.visibility = if (enabled) View.INVISIBLE else View.VISIBLE
    }

    fun hideOffline(): Boolean {
        val panel = offline ?: return false
        content.removeView(panel)
        offline = null
        return true
    }

    fun showOffline(url: String) {
        if (locked()) return
        hideOffline()
        offline = vertical().apply {
            setBackgroundColor(0xfff7f3ff.toInt())
            gravity = Gravity.CENTER
            addView(label("Sem conexão com o Suíri", 24).apply { setTextColor(0xff241743.toInt()) })
            addView(label("Confira a internet e tente novamente. Seus dados não foram apagados.", 16)
                .apply { setTextColor(0xff241743.toInt()) })
            addView(action("Tentar novamente") { hideOffline(); web.loadUrl(url) })
        }
        content.addView(offline, FrameLayout.LayoutParams(-1, -1))
    }

    fun closeRoutine() {
        request++
        dialog?.dismiss()
        dialog = null
    }

    fun openRoutine() {
        if (locked() || !isSite(web.url)) return
        closeRoutine()
        val root = vertical()
        root.addView(label("Suíri · Rotina rápida", 24))
        for ((key, title) in listOf("missoes" to "Missões", "mercado" to "Mercado", "agenda" to "Agenda")) {
            root.addView(action(title) { section = key; load(null) })
        }
        rows = vertical()
        val scroll = ScrollView(owner).apply { addView(rows) }
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        root.addView(action("Voltar ao Suíri", ::closeRoutine))
        dialog = Dialog(owner).apply {
            setContentView(root)
            show()
            window?.setLayout(-1, -1)
        }
        load(null)
    }

    private fun load(id: String?) {
        val ticket = ++request
        rows.removeAllViews()
        rows.addView(label("Carregando…", 16))
        val quoted = id?.let(JSONObject::quote) ?: "null"
        web.evaluateJavascript("window.SuiriRotinaNativa?.solicitar($ticket,${JSONObject.quote(section)},$quoted)") {
            poll(ticket, 0)
        }
    }

    private fun active(ticket: Int) = request == ticket && !locked() && dialog?.isShowing == true

    private fun poll(ticket: Int, attempt: Int) {
        if (!active(ticket)) return
        web.evaluateJavascript("JSON.stringify(window.SuiriRotinaNativa?.resultado($ticket)||null)") { value ->
            if (!active(ticket)) return@evaluateJavascript
            val result = try {
                val outer = JSONTokener(value).nextValue()
                (if (outer is String) JSONTokener(outer).nextValue() else outer) as? JSONObject
            } catch (_: Exception) { null }
            if (result == null && attempt < 40) {
                web.postDelayed({ poll(ticket, attempt + 1) }, 300)
                return@evaluateJavascript
            }
            rows.removeAllViews()
            val items = result?.optJSONArray("itens")
            when {
                result == null -> rows.addView(label("Não foi possível carregar. Tente novamente.", 16))
                result.has("erro") -> rows.addView(label(result.optString("erro"), 16))
                items == null || items.length() == 0 -> rows.addView(label("Nenhum item para exibir.", 16))
                else -> for (i in 0 until minOf(50, items.length())) {
                    val row = items.optJSONObject(i) ?: continue
                    val id = row.optString("id")
                    rows.addView(label(row.optString("titulo"), 18))
                    if (row.optBoolean("acao")) rows.addView(action(row.optString("botao", "Confirmar")) { load(id) })
                }
            }
        }
    }

    fun readTour() {
        val ticket = ++tourId
        val page = web.url ?: return
        web.evaluateJavascript("window.SuiriTextoTour || ''") { value ->
            if (ticket != tourId || page != web.url || value == null) return@evaluateJavascript
            val text = try { JSONTokener(value).nextValue() as? String } catch (_: JSONException) { null }
            if (text == null || text.length !in 1..1800) return@evaluateJavascript
            textToRead = text
            if (voice == null) {
                voice = TextToSpeech(owner) { status ->
                    web.post {
                        val speaker = voice ?: return@post
                        ready = status == TextToSpeech.SUCCESS &&
                            speaker.setLanguage(Locale.forLanguageTag("pt-BR")) >= TextToSpeech.LANG_AVAILABLE
                        if (ready) {
                            speaker.setSpeechRate(.92f)
                            speak()
                        } else {
                            textToRead = null
                            owner.message("A voz em português não está instalada no Android.")
                        }
                    }
                }
            } else if (ready) speak()
        }
    }

    private fun speak() {
        val text = textToRead ?: return
        textToRead = null
        voice?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "manual-suiri")
    }

    fun stopTour() {
        tourId++
        textToRead = null
        voice?.stop()
    }

    fun close() {
        closeRoutine()
        stopTour()
        voice?.shutdown()
        voice = null
    }
}
