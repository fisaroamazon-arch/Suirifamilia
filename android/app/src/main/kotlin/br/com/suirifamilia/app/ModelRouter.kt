package br.com.suirifamilia.app

/** A sugestão não dispara download. A decisão é recalculada antes de aceitar o trabalho. */
internal object ModelRouter {
    fun choose(mode: String, image: Boolean, complex: Boolean, paused: Boolean, economic: Boolean,
               available: (String) -> Boolean): String {
        if (paused || mode !in setOf("auto", "essential", "advanced")) return ""
        val candidates = when {
            image && economic -> emptyList()
            image -> listOf("vision")
            economic -> listOf("essential")
            mode != "auto" -> listOf(mode)
            complex -> listOf("advanced", "essential")
            else -> listOf("essential", "advanced")
        }
        return candidates.firstOrNull(available).orEmpty()
    }
}
