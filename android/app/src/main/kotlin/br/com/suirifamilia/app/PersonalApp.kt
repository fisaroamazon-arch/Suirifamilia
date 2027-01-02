package br.com.suirifamilia.app

import android.webkit.WebView
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle

private val violet = Color(0xff6637bf)
private val navy = Color(0xff231a39)
private val gradient: Brush
    @Composable get() = when (MaterialTheme.colorScheme.background) {
        Color(0xffeffcfb), Color(0xff041a26) -> Brush.linearGradient(listOf(Color(0xff005876), Color(0xff006963)))
        Color(0xfffff4f6), Color(0xff211125) -> Brush.linearGradient(listOf(Color(0xff8f255c), Color(0xffab342d)))
        else -> Brush.linearGradient(listOf(Color(0xff6938bd), Color(0xff43389a), Color(0xff126b73)))
    }
private val light = lightColorScheme(
    primary = violet, onPrimary = Color.White, secondary = Color(0xff006d69),
    surface = Color.White, background = Color(0xfff6f4fc), onSurface = navy, onBackground = navy,
    secondaryContainer = Color(0xffeae2ff), onSecondaryContainer = Color(0xff452583)
)
private val dark = darkColorScheme(
    primary = Color(0xffcbb6ff), onPrimary = Color(0xff291051), secondary = Color(0xff79dbd0),
    surface = Color(0xff262238), background = Color(0xff171424), onSurface = Color(0xfff6f2ff),
    onBackground = Color(0xfff6f2ff), secondaryContainer = Color(0xff493572),
    onSecondaryContainer = Color(0xffeee5ff)
)

private fun palette(theme: String, night: Boolean): ColorScheme {
    val base = if (night) dark else light
    return when (theme) {
        "lagoa" -> if (night) base.copy(primary = Color(0xff26efd0), onPrimary = Color(0xff041a26),
            surface = Color(0xff092a39), background = Color(0xff041a26), secondaryContainer = Color(0xff103d49))
        else base.copy(primary = Color(0xff006963), background = Color(0xffeffcfb),
            secondaryContainer = Color(0xffd6f6f3), onSecondaryContainer = Color(0xff10343d))
        "jardim" -> if (night) base.copy(primary = Color(0xffff81aa), onPrimary = Color(0xff211125),
            surface = Color(0xff351b32), background = Color(0xff211125), secondaryContainer = Color(0xff4d243c))
        else base.copy(primary = Color(0xffad1954), background = Color(0xfffff4f6),
            secondaryContainer = Color(0xffffe2eb), onSecondaryContainer = Color(0xff411c33))
        else -> base
    }
}

@Composable
internal fun PersonalApp(web: WebView, panels: NativePanels, unlock: () -> Unit) {
    val state by panels.state.collectAsStateWithLifecycle()
    val night = state.shell.dark ?: isSystemInDarkTheme()
    MaterialTheme(colorScheme = remember(state.shell.theme, night) { palette(state.shell.theme, night) }) {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
            // Uma única WebView mantém sessão, histórico, formulários, jogos e sincronização.
            AndroidView(factory = { web }, modifier = Modifier.fillMaxSize())
            // A camada nativa intercepta toques fora dos controles, inclusive durante uma confirmação.
            if (state.covering) Spacer(Modifier.matchParentSize().pointerInput(Unit) {
                awaitPointerEventScope { while (true) awaitPointerEvent().changes.forEach { it.consume() } }
            })
            when {
                state.locked -> Gate(true, unlock)
                state.offline -> Gate(false, panels::retry)
                state.diagnostics -> ReportScreen(panels::deviceReport) { panels.back() }
                state.routine != null -> RoutineScreen(
                    requireNotNull(state.routine), state.shell, panels::load, panels::navigate, panels::closeRoutine
                )
                state.shell.tabs.isNotEmpty() -> Dock(state.shell, panels::navigate, Modifier.align(Alignment.BottomCenter))
            }
        }
    }
}

@Composable
private fun symbol(page: String) = painterResource(when (page) {
    "inicio" -> R.drawable.nav_inicio
    "missoes" -> R.drawable.nav_missoes
    "mercado" -> R.drawable.nav_mercado
    "financeiro" -> R.drawable.nav_financeiro
    "meuespaco" -> R.drawable.nav_meuespaco
    "calendario" -> R.drawable.nav_calendario
    else -> R.drawable.nav_familia
})

@Composable
internal fun Dock(shell: Shell, open: (String) -> Unit, modifier: Modifier) {
    Surface(modifier.padding(horizontal = 6.dp, vertical = 10.dp).widthIn(max = 640.dp).fillMaxWidth(),
        shape = RoundedCornerShape(30.dp), shadowElevation = 8.dp) {
        BoxWithConstraints(Modifier.padding(4.dp)) {
            val size = (maxWidth / shell.tabs.size).coerceAtLeast(48.dp)
            val labels = LocalDensity.current.fontScale <= 1.15f
            val list = rememberLazyListState()
            LaunchedEffect(shell.selected, shell.tabs, maxWidth) {
                val pos = shell.tabs.indexOfFirst { it.page == shell.selected }
                if (pos >= 0 && size * shell.tabs.size > maxWidth) list.scrollToItem(pos)
            }
            LazyRow(state = list, modifier = Modifier.fillMaxWidth().semantics { isTraversalGroup = true }) {
                items(shell.tabs, key = { it.page }) { tab ->
                    val active = tab.page == shell.selected
                    val paint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                    Column(Modifier.width(size).heightIn(min = 52.dp).clip(RoundedCornerShape(23.dp))
                        .background(if (active) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent)
                        .selectable(active, role = Role.Tab, onClick = { open(tab.page) })
                        .semantics { contentDescription = tab.title },
                        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(symbol(tab.page), null, tint = paint, modifier = Modifier.size(23.dp))
                        if (labels) Text(if (tab.page == "familia" && size < 84.dp && tab.title == "Configurações") "Ajustes" else tab.title, fontSize = 10.sp, lineHeight = 13.sp, maxLines = 1,
                            color = paint, overflow = TextOverflow.Ellipsis, modifier = Modifier.clearAndSetSemantics { })
                    }
                }
            }
        }
    }
}

@Composable
internal fun Gate(locked: Boolean, act: () -> Unit) {
    Column(Modifier.fillMaxSize().background(gradient).verticalScroll(rememberScrollState()).padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Icon(if (locked) Icons.Default.Lock else Icons.Default.Refresh, null, Modifier.size(46.dp), Color.White)
        Spacer(Modifier.height(20.dp))
        Text(if (locked) "Suíri protegido" else "Sem conexão com o Suíri", color = Color.White,
            style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(12.dp))
        Text(if (locked) "Use o desbloqueio do aparelho para continuar." else
            "Seus dados foram mantidos. Confira a conexão e tente abrir a página novamente.", color = Color.White)
        Spacer(Modifier.height(24.dp))
        FilledTonalButton(act, Modifier.heightIn(min = 50.dp)) {
            Text(if (locked) "Desbloquear Suíri" else "Tentar novamente")
        }
    }
}

@Composable
private fun Header(title: String, close: () -> Unit, refresh: (() -> Unit)?) {
    Row(Modifier.fillMaxWidth().background(gradient).padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically) {
        IconButton(close) { Icon(Icons.Default.Close, "Voltar ao Suíri", tint = Color.White) }
        Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium,
            color = Color.White, fontWeight = FontWeight.Bold)
        if (refresh != null) IconButton(refresh) { Icon(Icons.Default.Refresh, "Atualizar", tint = Color.White) }
    }
}

@Composable
internal fun RoutineScreen(
    data: Routine, shell: Shell, load: (Section, TaskRow?) -> Unit, open: (String) -> Unit, close: () -> Unit
) {
    val section = data.section
    var confirm by remember(data.ticket) { mutableStateOf<TaskRow?>(null) }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Header("Rotina rápida", close, if (data.loading) null else ({ load(section, null) }))
        LazyColumn(Modifier.fillMaxSize().widthIn(max = 660.dp), contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp), state = key(section) { rememberLazyListState() }) {
            item {
                val tabs = rememberLazyListState()
                LaunchedEffect(section) { tabs.scrollToItem(shell.sections.indexOf(section).coerceAtLeast(0)) }
                LazyRow(state = tabs, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(shell.sections) { tab ->
                        FilterChip(selected = tab == section, onClick = { load(tab, null) }, enabled = !data.writing,
                            label = { Text(tab.title) }, modifier = Modifier.heightIn(min = 48.dp))
                    }
                }
            }
            item {
                Text(when (section) {
                    Section.Missions -> "Missões em aberto"
                    Section.Shopping -> "Lista e carrinho"
                    Section.Agenda -> "Agenda de hoje"
                }, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold,
                    modifier = Modifier.semantics { heading() })
            }
            when {
                data.loading -> item {
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                    Text(if (data.writing) "Conferindo alteração…" else "Carregando…")
                }
                data.error != null -> item {
                    Text(data.error)
                    Button({ load(section, null) }) { Text("Atualizar lista") }
                }
                data.rows.isEmpty() -> item { Text("Nenhum item para exibir.") }
                else -> {
                    item {
                        Text(if (data.total > data.rows.size) "Exibindo ${data.rows.size} de ${data.total}. Abra a seção completa para ver os demais."
                            else when (section) {
                                Section.Missions -> "Pendentes · ${data.total}"
                                Section.Shopping -> "No carrinho · ${data.rows.count { it.done }} de ${data.total}"
                                Section.Agenda -> "Concluídos · ${data.rows.count { it.done }} de ${data.total}"
                            }, color = MaterialTheme.colorScheme.secondary)
                    }
                    items(data.rows, key = { it.id }) { row ->
                        Surface(shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    if (row.done) Icon(Icons.Default.CheckCircle, "Concluído", tint = MaterialTheme.colorScheme.secondary)
                                    else Icon(symbol(section.page), null, tint = MaterialTheme.colorScheme.primary)
                                    Spacer(Modifier.width(12.dp))
                                    Text(row.title, fontWeight = FontWeight.SemiBold)
                                }
                                if (row.action != null) TextButton({ confirm = row }, Modifier.align(Alignment.End)) {
                                    Text(row.action)
                                }
                            }
                        }
                    }
                }
            }
            if (shell.tabs.any { it.page == section.page }) item {
                OutlinedButton({ open(section.page) }, Modifier.fillMaxWidth(), enabled = !data.writing) {
                    Text("Abrir " + section.title)
                }
            }
        }
    }
    confirm?.let { row ->
        AlertDialog(onDismissRequest = { confirm = null }, title = { Text(row.action.orEmpty() + "?") },
            text = { Text(row.title, Modifier.verticalScroll(rememberScrollState())) },
            dismissButton = { TextButton({ confirm = null }) { Text("Cancelar") } },
            confirmButton = { Button({ confirm = null; load(section, row) }) { Text("Confirmar") } })
    }
}

@Composable
internal fun ReportScreen(read: () -> DeviceReport, close: () -> Unit) {
    var revision by remember { mutableIntStateOf(0) }
    var report by remember { mutableStateOf<DeviceReport?>(null) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(revision) {
        report = runCatching { read() }.getOrNull()
        failed = report == null
    }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Header("Diagnóstico do aparelho", close) { revision++ }
        LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val info = report
            if (info == null) item {
                if (failed) Text("Não foi possível medir agora. Tente atualizar.") else LinearProgressIndicator()
            } else {
                item {
                    Text(info.device, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text("Análise local. As condições podem mudar durante o uso.", style = MaterialTheme.typography.bodyMedium)
                }
                items(info.models) { model ->
                    Surface(shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp)) {
                            Text(model.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            val color = when (model.fit) {
                                Fit.Available -> MaterialTheme.colorScheme.secondary
                                Fit.Blocked -> MaterialTheme.colorScheme.error
                                Fit.Limited -> if (MaterialTheme.colorScheme.onSurface.red > .7f)
                                    Color(0xffffc067) else Color(0xff8c5000)
                                Fit.Unknown -> MaterialTheme.colorScheme.onSurfaceVariant
                            }
                            Text(model.fit.title, color = color, fontWeight = FontWeight.Bold)
                            Text(model.reason, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                items(info.values) { (name, value) ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(name, Modifier.weight(1f))
                        Text(value, Modifier.weight(0.8f), fontWeight = FontWeight.SemiBold)
                    }
                    HorizontalDivider(Modifier.padding(top = 9.dp))
                }
                item { Text("Estimativa baseada no catálogo desta versão. A RAM informada pelo Android exclui a expansão virtual. O reconhecimento local depende do idioma instalado.", style = MaterialTheme.typography.bodySmall) }
            }
        }
    }
}
