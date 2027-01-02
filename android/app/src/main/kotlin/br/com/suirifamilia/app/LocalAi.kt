package br.com.suirifamilia.app

/** Assinaturas JNI estáveis. A aplicação e o teste em Linux usam esta mesma classe. */
internal object LocalAi {
    @JvmStatic external fun generateNative(
        file: String, projector: String, prompt: ByteArray, image: ByteArray, threads: Int, tokens: Int
    ): ByteArray
    @JvmStatic external fun abortNative()
    @JvmStatic external fun resetNative()
}
