package br.com.suirifamilia.app

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "pt-rBR-w320dp-h600dp")
class ComposeScreenTest {
    @get:Rule val compose = createComposeRule()

    @Test fun shoppingActionRequiresConfirmation() {
        val row = TaskRow("item", "Arroz", "Colocar no carrinho", false)
        val shell = Shell("teste", sections = listOf(Section.Shopping))
        val data = Routine("teste", 1, Section.Shopping, loading = false, rows = listOf(row), total = 1)
        val calls = mutableListOf<TaskRow?>()
        compose.setContent {
            MaterialTheme { RoutineScreen(data, shell, { _, r -> calls.add(r) }, {}, {}) }
        }
        compose.onNodeWithText("Missões").assertDoesNotExist()
        compose.onNodeWithText("Colocar no carrinho").performScrollTo().performClick()
        compose.onNodeWithText("Cancelar").performClick()
        compose.runOnIdle { assertTrue(calls.isEmpty()) }
        compose.onNodeWithText("Colocar no carrinho").performClick()
        compose.onNodeWithText("Confirmar").performClick()
        compose.runOnIdle { assertEquals(listOf(row), calls) }
    }

    @Test fun diagnosticRefreshAndExit() {
        var reads = 0
        var closed = false
        compose.setContent {
            MaterialTheme {
                ReportScreen({
                    reads++
                    DeviceReport("Aparelho de teste", emptyList(),
                        listOf(Assessment("Vision", Fit.Limited, "Libere RAM")))
                }) { closed = true }
            }
        }
        compose.onNodeWithText("Libere RAM").assertExists()
        compose.onNodeWithContentDescription("Atualizar").performClick()
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Voltar ao Suíri").performClick()
        compose.runOnIdle {
            assertEquals(2, reads)
            assertTrue(closed)
        }
    }

    @Test fun compactNavigationOnlyShowsEnabledTabs() {
        val tabs = listOf(Tab("meuespaco","Perfil"), Tab("missoes","Missões"), Tab("mercado","Mercado"),
            Tab("inicio","Painel"), Tab("calendario","Agenda"), Tab("familia","Configurações"))
        val visited = mutableListOf<String>()
        compose.setContent {
            MaterialTheme { Dock(Shell("sessão", tabs, "inicio"), { visited.add(it) }, Modifier) }
        }
        compose.onNodeWithContentDescription("Finanças").assertDoesNotExist()
        compose.onNodeWithContentDescription("Painel").assertIsSelected()
        compose.onNodeWithContentDescription("Agenda").performClick()
        compose.runOnIdle { assertEquals(listOf("calendario"), visited) }
    }

    @Test fun offlineAndLockHaveDistinctActions() {
        var unlocked = false
        compose.setContent { MaterialTheme { Gate(true) { unlocked = true } } }
        compose.onNodeWithText("Tentar novamente").assertDoesNotExist()
        compose.onNodeWithText("Desbloquear Suíri").performScrollTo().performClick()
        compose.runOnIdle { assertTrue(unlocked) }
    }

    @Test fun offlineOffersRetry() {
        var retries = 0
        compose.setContent { MaterialTheme { Gate(false) { retries++ } } }
        compose.onNodeWithText("Tentar novamente").performScrollTo().performClick()
        compose.runOnIdle { assertEquals(1, retries) }
    }
}
