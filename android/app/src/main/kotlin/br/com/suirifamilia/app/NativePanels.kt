package br.com.suirifamilia.app

import android.speech.tts.TextToSpeech
import android.view.View
import android.webkit.WebView
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.*
import java.util.Locale

/** As telas vivem só nesta Activity. Nenhum conteúdo pessoal vai para o estado salvo pelo Android. */
internal class NativePanels(private val owner: MainActivity, private val web: WebView) {
    private val current = MutableStateFlow(PanelState())
    val state = current.asStateFlow()
    private var ui: PanelState
        get() = current.value
        set(value) {
            current.value = value
            // Uma sobreposição não deve disparar visibilitychange e apagar o rascunho do assistente.
            web.visibility = if (value.locked || value.offline) View.INVISIBLE else View.VISIBLE
            web.importantForAccessibility = if (value.covering) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
                else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
            if (value.covering && web.hasFocus()) web.clearFocus()
        }
    private var failedPage: String? = null
    private var request = 0
    private var timeout: Job? = null
    private var voice: TextToSpeech? = null
    private var ready = false
    private var textToRead: String? = null
    private var tourId = 0
    val supported = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)

    init {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "SuiriCompose", setOf(ORIGIN)) { _, msg, origin, main, reply ->
                if (!main || origin.toString().removeSuffix("/") != ORIGIN || !owner.assistantAllowed() ||
                    ui.locked || ui.offline) return@addWebMessageListener
                receive(msg.data) { response ->
                    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
                        reply.postMessage(response)
                }
            }
        }
    }

    private fun receive(raw: String?, reply: (String) -> Unit) {
        if (!owner.assistantAllowed() || ui.locked || ui.offline || raw == null) return
        try {
            require(raw.length <= 300_000)
            val data = JSONObject(raw)
            when (data.optString("type")) {
                "shell" -> {
                    val shell = Shell.parse(data)
                    val previous = ui
                    ui = previous.update(shell)
                    if (previous.routine != null && ui.routine == null) cancel(previous.routine)
                    reply(JSONObject().put("sessao", shell.session)
                        .put("ativa", shell.tabs.isNotEmpty()).toString())
                }
                "routine" -> {
                    val old = ui.routine ?: return
                    val next = old.receive(ui.shell, data)
                    if (old !== next) {
                        timeout?.cancel()
                        ui = ui.copy(routine = next)
                    }
                }
            }
        } catch (_: Exception) {
            clearSession()
        }
    }

    // WebView sem listener mantém a barra HTML. O aviso de prontidão não leva dados na URL.
    fun readLegacy() {
        if (supported || !owner.assistantAllowed()) return
        web.evaluateJavascript("window.SuiriRotinaNativa?.retirar?.()") { result ->
            if (!owner.assistantAllowed() || result == null || result.length > 320_000) return@evaluateJavascript
            val queue = try { JSONArray(result) } catch (_: JSONException) { return@evaluateJavascript }
            for (i in 0 until minOf(2, queue.length())) receive(queue.optJSONObject(i)?.toString()) { }
        }
    }

    fun sync() {
        if (owner.assistantAllowed() && !ui.offline)
            web.evaluateJavascript("window.SuiriRotinaNativa?.sincronizar?.()", null)
    }

    fun lock(enabled: Boolean) {
        if (enabled) clearSession()
        ui = ui.copy(locked = enabled)
        if (!enabled) sync()
    }

    fun clearSession() {
        cancel(ui.routine)
        ui = PanelState(locked = ui.locked, offline = ui.offline)
    }

    fun hideOffline(): Boolean {
        if (!ui.offline) return false
        failedPage = null
        ui = ui.copy(offline = false)
        return true
    }

    fun showOffline(url: String) {
        if (!isSite(url)) return
        clearSession()
        failedPage = url
        ui = ui.copy(offline = true)
    }

    fun retry() {
        val page = failedPage ?: return
        if (!ui.locked && hideOffline()) web.loadUrl(page)
    }

    private fun cancel(routine: Routine?) {
        timeout?.cancel()
        if (routine != null && isSite(web.url) && !owner.isDestroyed)
            web.evaluateJavascript("window.SuiriRotinaNativa?.cancelar?.(" + routine.ticket + ")", null)
    }

    fun closeRoutine() {
        cancel(ui.routine)
        ui = ui.copy(routine = null, diagnostics = false)
    }

    fun back(): Boolean {
        if (ui.diagnostics) ui = ui.copy(diagnostics = false)
        else if (ui.routine != null) closeRoutine()
        else return false
        return true
    }

    fun openRoutine() {
        val section = ui.shell.sections.firstOrNull()
        if (section == null || !owner.assistantAllowed()) {
            owner.message("Entre no seu perfil pessoal e confira o acesso à rotina.")
            sync()
        } else load(section)
    }

    fun deviceReport() = owner.deviceReport()

    fun diagnostic() {
        if (owner.assistantAllowed() && ui.shell.session.isNotEmpty()) ui = ui.copy(diagnostics = true)
    }

    fun navigate(page: String) {
        val shell = ui.shell
        val permit = shell.tabs.any { it.page == page }
        if (!permit || !owner.assistantAllowed()) return
        closeRoutine()
        web.evaluateJavascript("window.SuiriRotinaNativa?.ir?.('${shell.session}','$page')", null)
    }

    fun load(section: Section, action: TaskRow? = null) {
        val shell = ui.shell
        val previous = ui.routine
        if (shell.session.isBlank() || section !in shell.sections || !owner.assistantAllowed() ||
            previous?.writing == true || ui.diagnostics) return
        if (action != null && (previous == null || previous.loading || previous.section != section ||
                action.action == null || action !in previous.rows)) return
        cancel(previous)
        val next = Routine(shell.session, ++request, section, writing = action != null)
        ui = ui.copy(routine = next)
        val item = action?.let { JSONObject.quote(it.id) } ?: "null"
        val args = "'${shell.session}',$request,'${section.key}',$item,${action?.done == true}"
        web.evaluateJavascript("window.SuiriRotinaNativa?.pedir?.($args)", null)
        timeout = owner.lifecycleScope.launch {
            delay(20_000)
            if (ui.routine === next) {
                ui = ui.copy(routine = next.failed())
                cancel(next)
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
