package br.com.suirifamilia.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.*
import android.speech.*
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.util.ArrayDeque

/** Cada turno pertence à tela ativa. As chamadas da ponte e a fila ficam na thread principal. */
internal class VoiceAssistant(private val activity: MainActivity) {
    private val events = ArrayDeque<String>()
    private val main = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var phase = "idle"
    private var ready = false
    private var closed = false
    private var networkAllowed = false
    private var generation = 0

    private fun emit(type: String, value: String) {
        if (events.size >= 12) events.removeFirst()
        events.addLast(JSONObject().put("type", type).put("value", value).toString())
    }

    fun take(): String = events.pollFirst().orEmpty()

    private fun hasOffline() = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity)

    fun status(): JSONObject = try {
        JSONObject().put("phase", phase).put("offlineRecognition", hasOffline())
            .put("speechAvailable", SpeechRecognizer.isRecognitionAvailable(activity)).put("ttsReady", ready)
    } catch (_: Exception) { JSONObject().put("phase", "idle") }

    private fun releaseMic() {
        val old = recognizer ?: return
        recognizer = null
        runCatching { old.cancel() }
        runCatching { old.destroy() }
    }

    private fun end(type: String, value: String) {
        generation++
        releaseMic()
        networkAllowed = false
        phase = "idle"
        emit(type, value)
    }
    private fun fail(reason: String) = end("error", reason)

    fun listen(allowNetwork: Boolean) {
        if (closed || phase != "idle") return
        networkAllowed = allowNetwork
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            phase = "permission"
            activity.requestAssistantMic()
        } else start()
    }

    fun permissionResult(allowed: Boolean) {
        if (closed || phase != "permission") return
        if (allowed) start() else fail("Permissão de microfone não concedida.")
    }

    private fun start() {
        val ticket = ++generation
        releaseMic()
        try {
            val offline = !networkAllowed && hasOffline()
            if (!offline && !networkAllowed) return fail("Reconhecimento offline indisponível. Configure a voz local do Android ou autorize o reconhecimento online nesta sessão.")
            if (!offline && !SpeechRecognizer.isRecognitionAvailable(activity)) return fail("Nenhum serviço de reconhecimento de voz instalado.")
            val mic = if (offline) SpeechRecognizer.createOnDeviceSpeechRecognizer(activity)
                else SpeechRecognizer.createSpeechRecognizer(activity)
            recognizer = mic
            phase = "listening"
            mic.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    if (ticket == generation) emit("ready", if (offline) "offline" else "online")
                }
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onPartialResults(partialResults: Bundle?) = Unit
                override fun onEvent(eventType: Int, params: Bundle?) = Unit
                override fun onEndOfSpeech() {
                    if (ticket == generation) phase = "recognizing"
                }
                override fun onError(error: Int) {
                    if (ticket != generation) return
                    fail(when (error) {
                        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                            "Não consegui ouvir. Toque no microfone para tentar novamente."
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microfone sem permissão."
                        else -> "Reconhecimento de voz indisponível (código $error). Verifique o idioma português e o serviço de voz."
                    })
                }
                override fun onResults(results: Bundle?) {
                    if (ticket != generation) return
                    val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
                    if (text.isEmpty()) fail("Nenhuma fala reconhecida.") else end("transcript", text.take(3000))
                }
            })
            mic.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR").putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, offline))
        } catch (e: Exception) { fail("Não foi possível iniciar o microfone: ${e.javaClass.simpleName}") }
    }

    fun finishListening() {
        if (phase != "listening") return
        phase = "recognizing"
        try { recognizer?.stopListening() } catch (_: Exception) { fail("Não foi possível concluir a escuta.") }
    }

    fun speak(text: String) {
        if (text.isBlank() || closed || phase != "idle") return
        val safe = text.take(3500)
        phase = "preparing"
        val ticket = ++generation
        if (tts != null && ready) return speakNow(safe, ticket)
        tts?.shutdown()
        tts = TextToSpeech(activity) { status ->
            main.post {
                if (!closed && ticket == generation) {
                    ready = status == TextToSpeech.SUCCESS
                    if (ready) speakNow(safe, ticket) else fail("Síntese de voz não disponível.")
                }
            }
        }
    }

    private fun speakNow(text: String, ticket: Int) {
        val engine = tts ?: return fail("Voz local indisponível.")
        try {
            val best = engine.voices?.filter {
                !it.isNetworkConnectionRequired && it.locale.language == "pt" && it.locale.country.equals("BR", true) &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
            }?.maxByOrNull { it.quality }
            if (best == null || engine.setVoice(best) != TextToSpeech.SUCCESS)
                return fail("Instale uma voz português do Brasil offline nas configurações de síntese de voz do Android.")
            val id = "suiri-$ticket"
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) = Unit
                override fun onDone(utteranceId: String?) {
                    main.post { if (ticket == generation && id == utteranceId) end("spoken", "") }
                }
                @Deprecated("Compatibilidade com o serviço de voz")
                override fun onError(utteranceId: String?) {
                    main.post { if (ticket == generation && id == utteranceId) fail("Falha na leitura da resposta.") }
                }
            })
            phase = "speaking"
            if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS)
                fail("Não foi possível reproduzir a resposta.")
        } catch (_: Exception) { fail("Voz local indisponível.") }
    }

    fun stop() {
        generation++
        networkAllowed = false
        releaseMic()
        tts?.stop()
        phase = "idle"
        events.clear()
    }

    fun close() {
        closed = true
        stop()
        tts?.shutdown()
        tts = null
        ready = false
    }
}
