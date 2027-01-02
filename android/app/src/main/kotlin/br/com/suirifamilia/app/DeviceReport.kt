package br.com.suirifamilia.app

import android.os.Build
import android.os.Process
import org.json.JSONObject
import java.util.Locale

internal enum class Fit(val title: String) {
    Available("Compatível"), Limited("Com limitações"), Blocked("Incompatível"), Unknown("Não avaliado")
}
internal data class Assessment(val title: String, val fit: Fit, val reason: String)
internal data class DeviceReport(val device: String, val values: List<Pair<String, String>>, val models: List<Assessment>)

internal object DeviceAdvisor {
    private val options = mapOf("essential" to "Essencial", "advanced" to "Avançado", "vision" to "Vision")
    private fun amount(bytes: Long, unit: Double = 1073741824.0) =
        if (bytes < 0) "Desconhecido" else String.format(Locale.forLanguageTag("pt-BR"), "%.1f", bytes / unit) +
            if (unit == 1e9) " GB" else " GiB"
    private fun yes(flag: Boolean) = if (flag) "Sim" else "Não"

    fun assess(id: String, data: JSONObject, arm64: Boolean): Assessment {
        val models = data.optJSONArray("models")
        val m = (0 until (models?.length() ?: 0)).mapNotNull { models?.optJSONObject(it) }
            .firstOrNull { it.optString("id") == id }
        val title = options.getValue(id)
        fun result(fit: Fit, reason: String) = Assessment(title, fit, reason)
        if (!arm64) return result(Fit.Blocked, "O motor requer ARM64 e um processo de 64 bits.")
        if (m == null || !data.optBoolean("engine") || data.optLong("ram") <= 0 ||
            m.optLong("ramMin") <= 0 || m.optLong("freeRamMin") <= 0 || m.optLong("bytes") <= 0)
            return result(Fit.Unknown, "Motor ou catálogo indisponível para a avaliação.")
        if (data.optLong("ram") < m.getLong("ramMin"))
            return result(Fit.Blocked, "O catálogo atual exige " + amount(m.getLong("ramMin")) + " de RAM física utilizável.")
        val installed = m.optBoolean("installed")
        val need = m.getLong("bytes") + 300_000_000L
        val reasons = buildList {
            if (data.optBoolean("paused")) add(data.optString("reason").ifBlank { "Processamento pausado" })
            if (data.optLong("available") < m.getLong("freeRamMin")) add("Libere RAM até atingir " + amount(m.getLong("freeRamMin")))
            if (!installed && data.optLong("free") < need) add("Disponibilize " + amount(need, 1e9) + " no armazenamento")
            if (data.optBoolean("economic") && id != "essential") add("Aguarde o fim do modo econômico")
            if (!installed && data.optInt("thermal") >= 2) add("Aguarde o aparelho esfriar para baixar")
        }
        if (reasons.isNotEmpty()) return result(Fit.Limited, reasons.joinToString(". ") + ".")
        if (!data.has("available") || (!installed && !data.has("free"))) return result(Fit.Unknown, "Informações incompletas.")
        return result(Fit.Available, if (installed) "Instalado. Teste o modelo nas preferências da IA."
            else "Download opcional de " + amount(m.getLong("bytes"), 1e9) + ".")
    }

    fun read(data: JSONObject): DeviceReport {
        val arm = "arm64-v8a" in Build.SUPPORTED_ABIS && Process.is64Bit()
        val thermal = when (data.optInt("thermal", -1)) {
            0 -> "Normal"
            1 -> "Leve"
            2 -> "Moderado"
            in 3..6 -> "Elevado"
            else -> "Não informado"
        }
        val charge = data.optInt("battery", -1)
        val voice = data.optJSONObject("voice")
        val values = listOf(
            "Android" to Build.VERSION.RELEASE,
            "Processador" to (Build.SUPPORTED_ABIS.firstOrNull() ?: "Desconhecido"),
            "Núcleos disponíveis" to Runtime.getRuntime().availableProcessors().toString(),
            "ARM64 ativo" to yes(arm),
            "RAM utilizável" to amount(data.optLong("ram", -1)),
            "RAM livre" to amount(data.optLong("available", -1)),
            "Espaço livre" to amount(data.optLong("free", -1), 1e9),
            "Bateria" to if (charge in 0..100) "$charge%" else "Desconhecida",
            "Carregando" to yes(data.optBoolean("charging")),
            "Economia de energia" to yes(data.optBoolean("powerSave")),
            "Aquecimento" to thermal,
            "Reconhecimento local" to if (Build.VERSION.SDK_INT < 31 || voice?.has("offlineRecognition") != true)
                "Não avaliado" else yes(voice.optBoolean("offlineRecognition"))
        )
        return DeviceReport(Build.MANUFACTURER + " " + Build.MODEL, values, options.keys.map { assess(it, data, arm) })
    }
}
