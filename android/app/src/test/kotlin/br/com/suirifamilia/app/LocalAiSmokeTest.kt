package br.com.suirifamilia.app

import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

class LocalAiSmokeTest {
    @Test fun realEssentialModel() {
        val library = System.getenv("SUIRI_SMOKE_LIB")
        val model = System.getenv("SUIRI_SMOKE_MODEL")
        assumeTrue("Requer biblioteca e modelo locais", library != null || model != null)
        System.load(requireNotNull(library))
        requireNotNull(model)
        val samples = listOf(
            "Qual é a capital do Brasil? Responda só com o nome da cidade." to "brasília",
            "Quanto é 7 mais 5? Responda com um número." to "12",
            "Extraia apenas o nome do produto: 3 pacotes de arroz por 18 reais." to "arroz",
            "A reunião de João começa às 14h e termina às 16h. A que horas começa?" to "14"
        )
        val matches = samples.count { (question, expected) ->
            LocalAi.resetNative()
            val answer = LocalAi.generateNative(model, "", question.toByteArray(), byteArrayOf(), 4, 64)
                .decodeToString().trim()
            assertTrue("Sem resposta do modelo", answer.isNotBlank())
            val match = answer.contains(expected, ignoreCase = true)
            println("SUIRI-BENCH $question => " + answer.replace('\n', ' ') + " / $match")
            match
        }
        println("SUIRI-BENCH correspondências simples: $matches/" + samples.size)
    }
}
