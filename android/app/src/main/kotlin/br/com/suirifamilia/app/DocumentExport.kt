package br.com.suirifamilia.app

import android.app.Activity
import android.content.Intent
import androidx.activity.result.contract.ActivityResultContracts
import android.net.Uri
import android.util.Base64
import android.webkit.WebView
import org.json.JSONTokener
import java.time.LocalDate
import kotlin.concurrent.thread

internal class DocumentExport(private val owner: MainActivity, private val web: WebView) {
    companion object {
        private const val CHUNK = 65_536
        private const val LIMIT = 16_000_000
    }
    private val destination = owner.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        save(if (result.resultCode == Activity.RESULT_OK) result.data?.data else null)
    }
    private var reading = false
    private var pending: ByteArray? = null

    fun start(page: String, image: Boolean) {
        if (reading || pending != null) return
        reading = true
        read(page, image, StringBuilder())
    }

    private fun read(page: String, image: Boolean, data: StringBuilder) {
        if (web.url != page) return finish("Não foi possível receber o arquivo.")
        val offset = data.length
        web.evaluateJavascript("(window.SuiriPdfAndroid || '').slice($offset,${offset + CHUNK})") { result ->
            if (page != web.url || owner.isDestroyed) {
                finish("A página foi alterada durante a exportação.")
                return@evaluateJavascript
            }
            try {
                val chunk = JSONTokener(result).nextValue() as String
                require(chunk.length <= CHUNK && data.length + chunk.length <= LIMIT)
                data.append(chunk)
                if (chunk.length == CHUNK) {
                    read(page, image, data)
                    return@evaluateJavascript
                }
                val bytes = Base64.decode(data.toString(), Base64.DEFAULT)
                require(PersonalRules.validExport(bytes, image))
                pending = bytes
                val title = if (image) "meu-desenho-suiri.png" else "Suiri_Vida_em_Equilibrio_${LocalDate.now()}.pdf"
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(if (image) "image/png" else "application/pdf").putExtra(Intent.EXTRA_TITLE, title)
                destination.launch(intent)
                finish(null)
            } catch (_: Exception) {
                pending = null
                finish("Não foi possível abrir o seletor de arquivos.")
            }
        }
    }

    private fun finish(error: String?) {
        reading = false
        if (owner.isDestroyed) return
        if (isSite(web.url)) web.evaluateJavascript("delete window.SuiriPdfAndroid", null)
        if (error != null) owner.message(error)
    }

    private fun save(uri: Uri?) {
        val bytes = pending ?: return
        pending = null
        if (uri?.scheme != "content") return
        thread(name = "suiri-export") {
            val message = try {
                checkNotNull(owner.contentResolver.openOutputStream(uri, "wt")).use { it.write(bytes) }
                "Arquivo salvo."
            } catch (_: Exception) { "Não foi possível salvar o arquivo." }
            owner.runOnUiThread { if (!owner.isDestroyed) owner.message(message) }
        }
    }
}
