package br.com.suirifamilia.app

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.SystemClock
import android.util.Base64
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Ponte exclusiva da janela principal. Não recebe cliente do banco nem sessão de autenticação. */
internal class PersonalAssistant(private val owner: MainActivity, view: WebView) {
    private val images = Executors.newSingleThreadExecutor()
    private val engine = lazy { LocalEngine(owner) }
    private val voice = VoiceAssistant(owner)
    private var photo: Uri? = null
    private var shared: String? = null
    private var expires = 0L
    @Volatile private var epoch = 0
    private var processing = false

    init {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(view, "SuiriLocal", setOf(ORIGIN)) { _, message, source, mainFrame, reply ->
                if (!mainFrame || source.toString() !in setOf(ORIGIN, "$ORIGIN/") || !owner.assistantAllowed())
                    return@addWebMessageListener
                var id = ""
                try {
                    val data = message.data ?: return@addWebMessageListener
                    if (data.length > 6_900_000) return@addWebMessageListener
                    val request = JSONObject(data)
                    id = request.getString("id")
                    if (!id.matches(Regex("[a-zA-Z0-9_-]{1,72}"))) return@addWebMessageListener
                    dispatch(request, id, reply)
                } catch (_: Exception) { send(reply, id, null, "Não foi possível concluir a operação local.") }
            }
        }
    }

    @Suppress("DEPRECATION")
    fun receive(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        discard()
        try {
            when {
                intent.type == "text/plain" -> shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.take(3000)?.toString()
                intent.type?.startsWith("image/") == true &&
                    (intent.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0 ->
                    photo = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.takeIf { it.scheme == "content" }
            }
            expires = SystemClock.elapsedRealtime() + 120_000
        } catch (_: Exception) { discard() }
        intent.removeExtra(Intent.EXTRA_STREAM)
        intent.removeExtra(Intent.EXTRA_TEXT)
        intent.clipData = null
        intent.action = null
    }

    private fun discard() {
        photo = null
        shared = null
        expires = 0
    }

    private fun send(reply: JavaScriptReplyProxy, id: String, value: Any?, error: String? = null) {
        try {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
            reply.postMessage(JSONObject().put("id", id).put("value", value).put("error", error).toString())
        } catch (_: Exception) { /* WebView já encerrada. */ }
    }

    private fun dispatch(q: JSONObject, id: String, reply: JavaScriptReplyProxy) {
        val model = q.optString("model")
        val job = q.optString("job")
        if (SystemClock.elapsedRealtime() > expires) discard()
        val value: Any = when (q.getString("op")) {
            "pending" -> return send(reply, id, photo != null || shared != null)
            "clear" -> { stop(); discard(); true }
            "share" -> {
                val uri = photo
                val text = shared
                discard()
                if (uri != null) return image(reply, id, uri, null)
                if (text == null) return send(reply, id, null, "Compartilhamento expirado.")
                JSONObject().put("text", text)
            }
            "ocr" -> return image(reply, id, null, q.getString("image"))
            "status" -> status(q)
            "ask" -> engine.value.ask(q.optString("mode", model), q.optString("prompt"), q.optString("image"), job, q.optBoolean("complex"))
            "download" -> engine.value.fetch(model, job, q.optBoolean("metered"))
            "play" -> engine.value.retryPack()
            "remove" -> engine.value.remove(model)
            "take" -> engine.value.take(job)
            "cancel" -> { if (engine.isInitialized()) engine.value.cancel(); voice.stop(); true }
            "listen" -> { voice.listen(q.optBoolean("network")); true }
            "finish" -> { voice.finishListening(); true }
            "speak" -> { voice.speak(q.optString("text")); true }
            "voice" -> voice.take()
            else -> throw IllegalArgumentException()
        }
        val error = if (value == false) engine.value.diagnostic.ifEmpty { "Operação indisponível." } else null
        send(reply, id, value, error)
    }

    private fun image(reply: JavaScriptReplyProxy, id: String, uri: Uri?, encoded: String?) {
        if (processing) return send(reply, id, null, "Aguarde a leitura anterior.")
        processing = true
        val ticket = epoch
        images.execute {
            val output = try {
                val data = if (uri == null) Base64.decode(requireNotNull(encoded), Base64.DEFAULT) else readImage(uri, ticket)
                val bitmap = decode(data)
                try {
                    check(ticket == epoch)
                    if (uri != null) {
                        val jpeg = ByteArrayOutputStream()
                        check(bitmap.compress(Bitmap.CompressFormat.JPEG, 85, jpeg))
                        JSONObject().put("image", Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP))
                    } else {
                        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).use { reader ->
                            val task = reader.process(InputImage.fromBitmap(bitmap, 0))
                            JSONObject().put("text", Tasks.await(task, 25, TimeUnit.SECONDS).text.take(8500))
                        }
                    }
                } finally { if (uri != null) bitmap.recycle() }
            } catch (_: Exception) { null } catch (_: OutOfMemoryError) { null }
            owner.runOnUiThread {
                processing = false
                if (ticket == epoch && owner.assistantAllowed())
                    send(reply, id, output, if (output == null) "Imagem ilegível ou muito grande." else null)
            }
        }
    }

    private fun readImage(uri: Uri, ticket: Int): ByteArray {
        val data = ByteArrayOutputStream()
        requireNotNull(owner.contentResolver.openInputStream(uri)).use { input ->
            val chunk = ByteArray(32768)
            while (true) {
                val n = input.read(chunk)
                if (n < 0) break
                check(ticket == epoch && data.size() + n <= 15_000_000)
                data.write(chunk, 0, n)
            }
        }
        return data.toByteArray()
    }

    private fun decode(data: ByteArray): Bitmap {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(data, 0, data.size, options)
        with(options) {
            require(outWidth in 1..20000 && outHeight in 1..20000)
            inJustDecodeBounds = false
            inSampleSize = 1
            while (maxOf(outWidth, outHeight) / inSampleSize > 1920) inSampleSize *= 2
        }
        return requireNotNull(BitmapFactory.decodeByteArray(data, 0, data.size, options))
    }

    fun status(selection: JSONObject? = null): JSONObject = engine.value.status(selection).put("voice", voice.status())
    fun permission(ok: Boolean) = voice.permissionResult(ok)
    fun stop() {
        epoch++
        if (engine.isInitialized()) engine.value.clear()
        voice.stop()
    }

    fun close() {
        epoch++
        discard()
        images.shutdownNow()
        if (engine.isInitialized()) engine.value.close()
        voice.close()
    }
}
