package br.com.suirifamilia.app

import android.content.Context
import android.os.Build
import android.os.Process
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Somente um trabalho ativo. A ação de limpar invalida inclusive respostas nativas tardias. */
internal class LocalEngine(context: Context) {
    private val device = DeviceMonitor(context)
    private val store = ModelStore(context.applicationContext)
    private val worker = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean(false)
    private val detail = when {
        "arm64-v8a" !in Build.SUPPORTED_ABIS || !Process.is64Bit() -> "Arquitetura não compatível com o motor ARM64."
        else -> try {
            System.loadLibrary("suiri_ai")
            null
        } catch (e: LinkageError) { "Motor nativo: ${e.javaClass.simpleName}" }
          catch (e: SecurityException) { "Motor nativo indisponível." }
    }
    private val enabled get() = detail == null
    @Volatile private var cancelled = false
    @Volatile private var active = ""
    @Volatile private var phase = "idle"
    @Volatile private var progress = 0L
    @Volatile private var total = 0L
    private var request: String? = null
    private var answer: String? = null
    var diagnostic = ""
        private set

    private fun reject(text: String): Boolean {
        diagnostic = text
        return false
    }

    private fun route(state: JSONObject, mode: String, image: Boolean, complex: Boolean): String =
        ModelRouter.choose(mode, image, complex, !enabled || state.optBoolean("paused"), state.optBoolean("economic")) { id ->
            store.model(id)?.let { it.fits(state) && store.installed(it) } == true
        }

    fun status(selection: JSONObject? = null): JSONObject {
        try {
            val state = device.metrics()
            store.refresh()
            if (busy.get() && (state.optBoolean("paused") ||
                (state.optBoolean("economic") && active != "essential" && phase == "generating"))) cancel()
            if (selection?.has("mode") == true) state.put("choice",
                route(state, selection.optString("mode"), selection.optBoolean("visual"), selection.optBoolean("complex")))
            val list = JSONArray()
            for (model in store.models) {
                list.put(JSONObject().put("id", model.id).put("label", model.label).put("bytes", model.bytes)
                    .put("mb", (model.bytes + 999_999) / 1_000_000).put("ramMin", model.ram)
                    .put("freeRamMin", model.freeRam).put("installed", store.installed(model))
                    .put("compatible", enabled && model.fits(state)))
            }
            return state.put("engine", enabled).put("engineDetail", detail ?: "Motor carregado.")
                .put("catalogError", store.catalogError).put("diagnostic", diagnostic)
                .put("packState", store.packState).put("packProgress", store.packProgress).put("packTotal", store.packTotal)
                .put("models", list).put("busy", busy.get()).put("phase", phase).put("active", active)
                .put("progress", progress).put("total", total)
        } catch (_: Exception) {
            return JSONObject().put("engine", false).put("engineDetail", "Falha ao consultar o estado do dispositivo")
                .put("models", JSONArray())
        }
    }

    private fun checkResources(): JSONObject {
        if (cancelled || Thread.currentThread().isInterrupted) throw IOException("Operação cancelada.")
        val state = device.metrics()
        if (state.optBoolean("paused")) throw IOException("IA pausada: " + state.optString("reason"))
        return state
    }

    @Synchronized private fun begin(model: Model, job: String, download: Boolean, work: () -> String): Boolean {
        if (!enabled) return reject(requireNotNull(detail))
        if (job.isBlank() || worker.isShutdown) return reject("Operação indisponível.")
        if (!busy.compareAndSet(false, true)) return reject("Outra operação está em andamento.")
        diagnostic = ""
        cancelled = false
        active = model.id
        request = job
        answer = null
        phase = if (download) "downloading" else "generating"
        progress = 0
        total = if (download) model.bytes else 0
        worker.execute {
            var result = ""
            var failure = ""
            try {
                if (!download) {
                    LocalAi.resetNative()
                    checkResources()
                }
                result = work()
            } catch (e: Exception) { failure = e.message ?: "Não foi possível concluir a operação." }
              catch (_: LinkageError) { failure = "Motor nativo incompatível." }
              catch (_: OutOfMemoryError) { failure = "Memória insuficiente para o modelo." }
            finally {
                synchronized(this) {
                    if (request == job && !cancelled) {
                        answer = JSONObject().put("answer", result).put("error", failure)
                            .put("model", if (download) "" else model.id).toString()
                    }
                    active = ""
                    phase = "idle"
                    busy.set(false)
                }
            }
        }
        return true
    }

    @Synchronized fun take(id: String): String {
        if (id != request || busy.get()) return ""
        val data = answer.orEmpty()
        request = null
        answer = null
        return data
    }

    @Synchronized fun cancel() {
        cancelled = true
        if (enabled && phase == "generating") runCatching { LocalAi.abortNative() }
    }

    @Synchronized fun clear() {
        cancel()
        request = null
        answer = null
    }

    fun remove(id: String): Boolean {
        val model = store.model(id) ?: return reject("Modelo inválido.")
        return !busy.get() && store.remove(model)
    }

    fun retryPack() = store.retryPack()

    fun fetch(id: String, job: String, allowMetered: Boolean): Boolean {
        val model = store.model(id) ?: return reject("Modelo inválido.")
        val state = device.metrics()
        if (state.optBoolean("paused") || state.optInt("thermal") >= 2) return reject("Download pausado: " + state.optString("reason"))
        if (!state.optBoolean("online")) return reject("Sem conexão. Confira a rede e tente novamente.")
        if (!state.optBoolean("wifi") && !allowMetered) return reject("A rede mudou. Confirme o uso de dados móveis ou conecte-se ao Wi-Fi.")
        if (state.optLong("free") < model.bytes + 300_000_000L) return reject("Armazenamento insuficiente para o download.")
        if (store.installed(model)) return reject("Modelo já instalado. Remova para reinstalar.")
        return begin(model, job, true) {
            store.fetch(model, {
                val now = checkResources()
                if (now.optInt("thermal") >= 2) throw IOException("Aparelho aquecido. Aguarde e tente novamente.")
                if (!now.optBoolean("online") || (!allowMetered && !now.optBoolean("wifi")))
                    throw IOException("Conexão alterada. Confirme a rede e reinicie o download.")
            }) { bytes ->
                if (cancelled) throw IOException("Download cancelado.")
                progress += bytes
            }
            "Modelo baixado e verificado. Faça um teste antes de substituir outro modelo."
        }
    }

    fun ask(preferred: String, prompt: String, encoded: String, job: String, complex: Boolean): Boolean {
        if (prompt.isBlank() || prompt.length > 3500 || encoded.length > 6_800_000) return reject("Entrada vazia ou acima do limite.")
        if (!enabled) return reject(requireNotNull(detail))
        if (store.catalogError.isNotEmpty()) return reject(store.catalogError)
        val state = device.metrics()
        if (state.optBoolean("paused")) return reject("IA pausada: " + state.optString("reason"))
        if (preferred == "off") return reject("IA desativada nas configurações.")
        val visual = encoded.isNotEmpty()
        val eco = state.optBoolean("economic")
        if (visual && eco) return reject("Vision pausado no modo econômico: " + state.optString("reason"))
        val id = route(state, if (visual && preferred == "vision") "auto" else preferred, visual, complex)
        if (id.isEmpty()) return reject("Nenhum modelo instalado e compatível com este pedido neste momento.")
        if (id == "essential" && complex) return reject("Aguarde condições para usar o Avançado ou faça um pedido mais curto.")
        val model = store.model(id) ?: return reject("Modelo inválido.")
        if (!visual && id == "vision") return reject("Escolha um modelo de texto.")
        if (!store.installed(model)) return reject("Modelo ${model.label} não instalado. Abra Configurações da IA e baixe ou retome a entrega.")
        if (!model.fits(state)) return reject("RAM livre insuficiente agora para ${model.label}. Feche outros aplicativos ou selecione um modelo menor.")
        return begin(model, job, false) {
            val paths = model.files.map { item ->
                val file = store.file(model, item)
                store.verify(file, item) { checkResources() }
                file.absolutePath
            }
            val image = if (visual) Base64.decode(encoded, Base64.DEFAULT) else byteArrayOf()
            if (image.size > 5_000_000) throw IOException("Imagem acima do limite.")
            checkResources()
            val threads = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4)
            LocalAi.generateNative(paths.first(), if (visual) paths[1] else "", prompt.toByteArray(),
                image, threads, if (visual) 160 else 128).decodeToString()
        }
    }

    fun close() {
        clear()
        store.close()
        worker.shutdownNow()
    }
}
