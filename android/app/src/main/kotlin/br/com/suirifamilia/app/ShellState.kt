package br.com.suirifamilia.app

import org.json.JSONObject

internal enum class Section(val key: String, val title: String, val page: String) {
    Missions("missoes", "Missões", "missoes"),
    Shopping("mercado", "Mercado", "mercado"),
    Agenda("agenda", "Agenda", "calendario")
}

internal data class Tab(val page: String, val title: String)
internal data class Shell(
    val session: String = "",
    val tabs: List<Tab> = emptyList(),
    val selected: String = "",
    val sections: List<Section> = emptyList(),
    val dark: Boolean? = null,
    val theme: String = "orbita"
) {
    companion object {
        private val pages = setOf("inicio", "mercado", "missoes", "meuespaco", "calendario", "financeiro", "familia")
        private val uuid = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
        fun parse(data: JSONObject): Shell {
            val id = data.optString("sessao")
            if (!uuid.matches(id)) return Shell()
            val items = data.getJSONArray("abas")
            require(items.length() <= pages.size)
            val tabs = List(items.length()) { i ->
                val item = items.getJSONObject(i)
                val key = item.getString("id")
                val name = item.getString("nome")
                require(key in pages && name.isNotBlank() && name.length <= 36)
                Tab(key, name)
            }
            require(tabs.distinctBy { it.page }.size == tabs.size)
            val ids = data.getJSONArray("secoes")
            val sections = Section.entries.filter { section ->
                (0 until ids.length()).any { ids.optString(it) == section.key }
            }
            return Shell(id, tabs, data.optString("ativa"), sections, data.optBoolean("escuro"),
                data.optString("tema").takeIf { it in setOf("lagoa", "jardim", "orbita") } ?: "orbita")
        }
    }
}

internal data class TaskRow(val id: String, val title: String, val action: String?, val done: Boolean)

internal data class Routine(
    val session: String, val ticket: Int, val section: Section,
    val loading: Boolean = true, val writing: Boolean = false, val error: String? = null,
    val rows: List<TaskRow> = emptyList(), val total: Int = 0
) {
    fun accepts(shell: Shell) = session.isNotEmpty() && session == shell.session && section in shell.sections

    fun receive(shell: Shell, data: JSONObject): Routine {
        if (!loading || !accepts(shell) || ticket != data.optInt("n") || session != data.optString("sessao") ||
            data.optString("tipo") != section.key) return this
        val result = data.getJSONObject("resultado")
        if (result.has("erro")) return failed()
        val items = result.getJSONArray("itens")
        require(items.length() <= 120)
        val parsed = List(items.length()) { i ->
            val item = items.getJSONObject(i)
            val id = item.getString("id")
            require(id.matches(Regex("[a-zA-Z0-9_-]{1,120}")))
            val done = item.optBoolean("feita")
            val action = if (!item.optBoolean("acao")) null else when (section) {
                Section.Missions -> "Confirmar missão"
                Section.Shopping -> if (done) "Retirar do carrinho" else "Colocar no carrinho"
                Section.Agenda -> if (done) "Reabrir" else "Concluir"
            }
            TaskRow(id, item.getString("titulo").take(300).removePrefix("✓ "), action, done)
        }
        require(parsed.distinctBy { it.id }.size == parsed.size)
        return copy(loading = false, writing = false, rows = parsed,
            total = result.optInt("total", parsed.size).coerceAtLeast(parsed.size))
    }

    fun failed() = copy(loading = false, writing = false,
        error = if (writing) "Não foi possível confirmar a alteração. Atualize a lista antes de tentar outra vez."
        else "Não foi possível conferir os dados. Verifique a conexão e seu acesso a esta seção.")
}

internal data class PanelState(
    val locked: Boolean = false,
    val offline: Boolean = false,
    val shell: Shell = Shell(),
    val routine: Routine? = null,
    val diagnostics: Boolean = false
) {
    val covering get() = locked || offline || routine != null || diagnostics
    fun update(next: Shell): PanelState {
        if (locked || offline) return this
        return copy(shell = next, routine = routine?.takeIf { it.accepts(next) && shell.sections == next.sections },
            diagnostics = diagnostics && next.session.isNotEmpty() && next.session == shell.session)
    }
}
