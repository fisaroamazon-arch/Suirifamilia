package br.com.suirifamilia.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class NativeStateTest {
    private val session = "11c435c9-04c0-41cc-8367-95916a301e86"
    private val shell = Shell(session, sections = listOf(Section.Shopping))
    private val order = Routine(session, 4, Section.Shopping)
    private fun message() = JSONObject().put("n", 4).put("sessao", session).put("tipo", "mercado")
        .put("resultado", JSONObject().put("total", 1).put("itens", JSONArray().put(
            JSONObject().put("id", "p1").put("titulo", "Café").put("acao", true).put("feita", false))))

    @Test fun responseBoundToSessionTicketAndSection() {
        assertSame(order, order.receive(shell, message().put("n", 3)))
        assertSame(order, order.receive(shell, message().put("sessao", "outra")))
        assertSame(order, order.receive(shell, message().put("tipo", "agenda")))
        assertSame(order, order.receive(Shell(), message()))
        val shown = order.receive(shell, message())
        assertFalse(shown.loading)
        assertEquals("Café", shown.rows.single().title)
        assertSame(shown, shown.receive(shell, message()))
    }

    @Test fun permissionChangeDropsContent() {
        val active = PanelState(shell = shell, routine = order.receive(shell, message()), diagnostics = true)
        assertNull(active.update(Shell()).routine)
        assertFalse(active.update(Shell()).diagnostics)
        assertNull(active.update(shell.copy(session = "outro")).routine)
        assertNull(active.update(shell.copy(sections = emptyList())).routine)
        assertEquals(Shell(), PanelState(locked = true).update(shell).shell)
        assertEquals(Shell(), PanelState(offline = true).update(shell).shell)
    }

    @Test(expected = IllegalArgumentException::class) fun unknownNavigationTargetRejected() {
        Shell.parse(JSONObject().put("sessao", session).put("abas", JSONArray()
            .put(JSONObject().put("id", "externo").put("nome", "Teste"))))
    }

    @Test fun noActionFromUntrustedLabel() {
        val input = message()
        input.getJSONObject("resultado").getJSONArray("itens").getJSONObject(0)
            .put("botao","Apagar").put("acao",false)
        assertNull(order.receive(shell, input).rows.single().action)
    }

    @Test fun routerRespectsModesAndResources() {
        fun choose(mode: String = "auto", image: Boolean = false, complex: Boolean = false,
                   paused: Boolean = false, eco: Boolean = false) =
            ModelRouter.choose(mode, image, complex, paused, eco) { true }
        assertEquals("essential", choose())
        assertEquals("advanced", choose(complex = true))
        assertEquals("essential", choose("advanced", eco = true))
        assertEquals("vision", choose(image = true))
        assertEquals("", choose("off", image = true))
        assertEquals("", choose("vision"))
        assertEquals("", choose("other"))
        assertEquals("", choose(image = true, eco = true))
        assertEquals("", choose(paused = true))
        assertEquals("advanced", ModelRouter.choose("auto", false, false, false, false) { it == "advanced" })
        assertEquals("", ModelRouter.choose("auto", false, false, false, true) { it == "advanced" })
    }

    private fun device() = JSONObject().put("engine", true).put("ram", 8L shl 30)
        .put("available", 3L shl 30).put("free", 5L shl 30).put("thermal", 0)
        .put("models", JSONArray().put(JSONObject().put("id","advanced")
            .put("ramMin",7L shl 30).put("freeRamMin",2L shl 30).put("bytes",1L shl 30)))

    @Test fun distinguishesTemporaryAndPermanentConditions() {
        fun assess(data: JSONObject, arm: Boolean = true) = DeviceAdvisor.assess("advanced", data, arm).fit
        assertEquals(Fit.Available, assess(device()))
        assertEquals(Fit.Limited, assess(device().put("available", 1)))
        assertEquals(Fit.Limited, assess(device().put("free", 1)))
        assertEquals(Fit.Limited, assess(device().put("paused", true)))
        assertEquals(Fit.Limited, assess(device().put("economic", true)))
        assertEquals(Fit.Blocked, assess(device(), false))
        assertEquals(Fit.Blocked, assess(device().put("ram", 4L shl 30)))
        assertEquals(Fit.Unknown, assess(device().put("engine", false)))
        assertEquals(Fit.Unknown, assess(JSONObject()))
    }
}
