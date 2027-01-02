package br.com.suirifamilia.app

import android.content.Context
import android.os.SystemClock
import com.google.android.play.core.assetpacks.*
import com.google.android.play.core.assetpacks.model.AssetPackStatus
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale

internal data class ModelFile(val name: String, val size: Long, val sha256: String, val url: String)
internal data class Model(
    val id: String, val label: String, val bytes: Long,
    val ram: Long, val freeRam: Long, val files: List<ModelFile>
) {
    fun fits(metrics: JSONObject) = metrics.optLong("ram") >= ram && metrics.optLong("available") >= freeRam
}

internal class ModelStore(context: Context) {
    companion object { private const val PACK = "suiri_essencial" }
    private val dir = File(context.noBackupFilesDir, "liquid-models").apply { mkdirs() }
    private val packs = try { AssetPackManagerFactory.getInstance(context) } catch (_: Exception) { null }
    private val verified = mutableMapOf<String, String>()
    private var lastCheck = 0L
    private val listener = AssetPackStateUpdateListener { if (it.name() == PACK) update(it) }
    var packState = "Consultando entrega do Google Play"
        private set
    var packProgress = 0L
        private set
    var packTotal = 0L
        private set
    var catalogError = ""
        private set
    val models: List<Model> = try {
        val catalog = JSONArray(context.assets.open("public/ia-modelos.json").bufferedReader().use { it.readText() })
        List(catalog.length()) { i ->
            val m = catalog.getJSONObject(i)
            val files = m.getJSONArray("files")
            val id = m.getString("id")
            require(files.length() == if (id == "vision") 2 else 1)
            Model(id, m.getString("label"), m.getLong("bytes"), m.getLong("ramMin"), m.getLong("freeRamMin"),
                List(files.length()) { j ->
                    val f = files.getJSONObject(j)
                    val name = f.getString("name")
                    require(name.matches(Regex("[a-zA-Z0-9_.-]+[.]gguf")))
                    ModelFile(name, f.getLong("size"), f.getString("sha256"), f.getString("url"))
                })
        }.also { require(it.size == 3 && it.map(Model::id).toSet() == setOf("essential", "advanced", "vision")) }
    } catch (e: Exception) {
        catalogError = "Catálogo de modelos não disponível: ${e.javaClass.simpleName}"
        emptyList()
    }

    init {
        try { packs?.registerListener(listener); refresh() }
        catch (_: Exception) { packState = "Estado de entrega indisponível" }
    }

    private fun update(state: AssetPackState) {
        packProgress = state.bytesDownloaded()
        packTotal = state.totalBytesToDownload()
        packState = when (state.status()) {
            AssetPackStatus.PENDING -> "Entrega pendente"
            AssetPackStatus.DOWNLOADING -> "Google Play está baixando"
            AssetPackStatus.TRANSFERRING -> "Google Play está preparando os arquivos"
            AssetPackStatus.COMPLETED -> "Pacote entregue"
            AssetPackStatus.FAILED -> "Falha na entrega Google Play (${state.errorCode()})"
            AssetPackStatus.CANCELED -> "Entrega cancelada"
            AssetPackStatus.WAITING_FOR_WIFI -> "Aguardando Wi-Fi"
            AssetPackStatus.NOT_INSTALLED -> "Pacote não instalado"
            AssetPackStatus.REQUIRES_USER_CONFIRMATION -> "Aguardando confirmação no Google Play"
            else -> "Pacote ainda não disponível"
        }
    }

    fun refresh() {
        val now = SystemClock.elapsedRealtime()
        if (packs == null || lastCheck != 0L && now - lastCheck < 5000) return
        lastCheck = now
        try {
            packs.getPackStates(listOf(PACK)).addOnSuccessListener { it.packStates()[PACK]?.let(::update) }
                .addOnFailureListener { packState = "Entrega Google Play indisponível. Use Baixar Essencial." }
        } catch (_: Exception) { packState = "Entrega Google Play indisponível" }
    }

    fun retryPack(): Boolean {
        val essential = model("essential") ?: return false
        if (packs == null || installed(essential)) return false
        return try {
            packs.fetch(listOf(PACK)).addOnSuccessListener { it.packStates()[PACK]?.let(::update) }
                .addOnFailureListener { packState = "Falha na entrega Google Play. Baixe os dados Essencial pelo botão." }
            true
        } catch (_: Exception) { false }
    }

    fun close() { runCatching { packs?.unregisterListener(listener) } }
    fun model(id: String) = models.find { it.id == id }
    private fun folder(m: Model) = File(dir, m.id)

    fun file(m: Model, item: ModelFile): File {
        if (m.id == "essential") {
            val root = try { packs?.getPackLocation(PACK)?.assetsPath() } catch (_: Exception) { null }
            if (root != null) File(root, item.name).takeIf { it.isFile }?.let { return it }
        }
        return File(folder(m), item.name)
    }

    fun installed(m: Model) = m.files.all { item -> file(m, item).let { it.isFile && it.length() == item.size } }

    fun remove(model: Model): Boolean = try {
        if (model.id == "essential") packs?.removePack(PACK)
        verified.clear()
        folder(model).listFiles().orEmpty().all { it.delete() }
    } catch (_: Exception) { false }

    private fun MessageDigest.hex() = digest().joinToString("") { "%02x".format(Locale.ROOT, it.toInt() and 255) }

    fun verify(file: File, entry: ModelFile, checkResources: () -> Unit) {
        if (!file.isFile || file.length() != entry.size) throw IOException("Modelo incompleto.")
        val key = "${file.absolutePath}:${file.length()}:${file.lastModified()}"
        if (verified[key] == entry.sha256) return
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buffer = ByteArray(1024 * 1024)
            var bytes = 0
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                digest.update(buffer, 0, n)
                bytes += n
                if (bytes >= 8 * 1024 * 1024) { checkResources(); bytes = 0 }
            }
        }
        if (digest.hex() != entry.sha256) throw IOException("Integridade do modelo inválida. Remova e baixe novamente.")
        verified[key] = entry.sha256
    }

    fun fetch(model: Model, checkNetwork: () -> Unit, progress: (Int) -> Unit) {
        val target = folder(model)
        if (!target.isDirectory && !target.mkdirs()) throw IOException("Armazenamento indisponível.")
        for (item in model.files) {
            val dest = File(target, item.name)
            if (dest.isFile) {
                try {
                    verify(dest, item, checkNetwork)
                    progress(dest.length().toInt())
                    continue
                } catch (error: IOException) {
                    checkNetwork()
                    if (!dest.delete()) throw error
                }
            }
            download(item, dest, checkNetwork, progress)
        }
    }

    private fun download(item: ModelFile, dest: File, checkNetwork: () -> Unit, progress: (Int) -> Unit) {
        var url = URL(item.url)
        val partial = File(dest.path + ".part")
        try {
            repeat(8) {
                checkNetwork()
                if (url.protocol != "https" || url.userInfo != null) throw IOException("Origem inválida.")
                val conn = url.openConnection() as HttpURLConnection
                try {
                    conn.instanceFollowRedirects = false
                    conn.setRequestProperty("Accept-Encoding", "identity")
                    conn.setRequestProperty("User-Agent", "Suiri-Pessoal-Android/1.0.31")
                    conn.connectTimeout = 20_000
                    conn.readTimeout = 30_000
                    val code = conn.responseCode
                    if (code in 300..399) {
                        url = URL(url, conn.getHeaderField("Location") ?: throw IOException("Redirecionamento inválido."))
                        return@repeat
                    }
                    if (code != 200) throw IOException("Servidor indisponível (HTTP $code).")
                    val digest = MessageDigest.getInstance("SHA-256")
                    var count = 0L
                    var last = 0L
                    conn.inputStream.buffered().use { input ->
                        FileOutputStream(partial).use { out ->
                            val buffer = ByteArray(256 * 1024)
                            while (true) {
                                val n = input.read(buffer)
                                if (n < 0) break
                                count += n
                                if (count > item.size) throw IOException("Tamanho inesperado.")
                                if (count - last >= 4 * 1024 * 1024) { checkNetwork(); last = count }
                                digest.update(buffer, 0, n)
                                out.write(buffer, 0, n)
                                progress(n)
                            }
                            out.fd.sync()
                        }
                    }
                    if (count != item.size || digest.hex() != item.sha256) throw IOException("Integridade do download inválida.")
                    checkNetwork()
                    if (!partial.renameTo(dest)) throw IOException("Não foi possível concluir a instalação.")
                    return
                } finally { conn.disconnect() }
            }
            throw IOException("Download não disponível.")
        } finally { if (partial.exists()) partial.delete() }
    }
}
