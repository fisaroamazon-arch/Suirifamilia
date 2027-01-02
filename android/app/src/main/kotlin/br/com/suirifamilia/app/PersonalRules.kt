package br.com.suirifamilia.app

/** Validações sem dependência de Activity ou rede. */
internal object PersonalRules {
    val screens = setOf("inicio", "calendario", "financeiro")
    val nonce = Regex("[a-f0-9]{64}")
    val oauthCode = Regex("[a-zA-Z0-9_-]{12,256}")
    val alertId = Regex("[a-zA-Z0-9_-]{1,110}")
    private val safePath = Regex("[a-zA-Z0-9_.@/-]+")

    fun ownProfile(profile: String): Boolean {
        val ids = profile.split(':')
        return ids.size == 3 && ids.all { it.isNotBlank() } && ids[1] == ids[2]
    }

    fun site(scheme: String?, host: String?, port: Int, path: String?) =
        scheme == "https" && host == "fisaroamazon-arch.github.io" &&
            (port == -1 || port == 443) && path?.startsWith("/Suirifamilia/") == true &&
            ".." !in path && '\\' !in path

    fun mime(path: String): String? = when {
        ".." in path || !safePath.matches(path) -> null
        path in setOf("index.html", "mulher.html", "homem.html") -> "text/html"
        path.endsWith(".js") -> "application/javascript"
        path.endsWith(".css") -> "text/css"
        path.endsWith(".svg") -> "image/svg+xml"
        path.endsWith(".woff2") -> "font/woff2"
        path.endsWith(".woff") -> "font/woff"
        path == "manifest.json" -> "application/manifest+json"
        else -> null
    }

    fun validExport(bytes: ByteArray, image: Boolean): Boolean {
        val prefix = if (image) byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10) else "%PDF-".toByteArray()
        return bytes.size >= prefix.size && prefix.indices.all { bytes[it] == prefix[it] }
    }
}
