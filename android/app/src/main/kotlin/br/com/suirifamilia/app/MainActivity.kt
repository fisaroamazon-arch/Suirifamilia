package br.com.suirifamilia.app

import android.Manifest
import androidx.activity.ComponentActivity
import androidx.compose.ui.platform.ComposeView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.OnBackPressedCallback
import android.content.*
import android.content.pm.PackageManager
import android.content.res.AssetManager
import android.graphics.Insets
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.net.Uri
import android.os.*
import android.speech.RecognizerIntent
import android.view.*
import android.webkit.*
import android.widget.*
import org.json.JSONObject
import java.io.IOException

private const val SITE = "https://fisaroamazon-arch.github.io/Suirifamilia/"
internal const val ORIGIN = "https://fisaroamazon-arch.github.io"
private const val WEB_CLIENT_ID = "875568585629-ne57nks0sgdd4abgmnk40un20cv75bng.apps.googleusercontent.com"
internal fun isSite(url: String?) = url != null && isSite(Uri.parse(url))
internal fun isSite(url: Uri) = PersonalRules.site(url.scheme, url.host, url.port, url.path)

private fun interfaceLocal(assets: AssetManager, req: WebResourceRequest): WebResourceResponse? {
    if (req.method != "GET" || !isSite(req.url)) return null
    val path = req.url.path?.removePrefix("/Suirifamilia/")?.ifEmpty { "index.html" } ?: return null
    val mime = PersonalRules.mime(path) ?: return null
    return try {
        WebResourceResponse(mime, if (mime.startsWith("font/")) null else "UTF-8", 200, "OK",
            mapOf("Cache-Control" to "no-store"), assets.open("interface29/$path"))
    } catch (_: IOException) { null }
}

// ServiceWorkerController é global. Não manter uma Activity viva ao trocar de tela.
private class LocalAssets(private val assets: AssetManager) : ServiceWorkerClient() {
    override fun shouldInterceptRequest(request: WebResourceRequest) = interfaceLocal(assets, request)
}

@Suppress("DEPRECATION")
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var assistant: PersonalAssistant
    private lateinit var alerts: Alerts
    private lateinit var sheets: NativePanels
    private lateinit var exports: DocumentExport
    private lateinit var content: FrameLayout
    private var locked = false
    private var prompting = false
    private var foreground = false
    private var pageGeneration = 0
    private var choosingGoogle = false
    private var fullScreen = false
    private var pianoOpen = false
    private var previousFlags = 0
    private var gallery: ValueCallback<Array<Uri>>? = null
    private var camera: PermissionRequest? = null

    internal fun deviceReport() = DeviceAdvisor.read(assistant.status())

    internal fun assistantAllowed(): Boolean {
        if (locked || !foreground || isFinishing || isDestroyed) return false
        val uri = web.url?.let(Uri::parse) ?: return false
        return isSite(uri) && uri.path in setOf("/Suirifamilia/", "/Suirifamilia/index.html")
    }

    private fun chooseGoogle(nonce: String?) {
        if (choosingGoogle || locked || nonce == null || !PersonalRules.nonce.matches(nonce)) return
        val generation = pageGeneration
        choosingGoogle = true
        fun complete(token: String?) {
            choosingGoogle = false
            if (isDestroyed || isFinishing || generation != pageGeneration || !isSite(web.url)) return
            val encoded = token?.let(JSONObject::quote) ?: "null"
            web.evaluateJavascript("window.suiriGoogleResultado?.('$nonce',$encoded)", null)
        }
        try { GoogleSuiri.start(this, WEB_CLIENT_ID, nonce, ::complete) }
        catch (_: RuntimeException) { complete(null) }
    }

    private fun features() = buildString {
        append(" SuiriFamiliaAndroid/1 SuiriFamiliaPDF/1 SuiriFamiliaAlertas/1 SuiriFamiliaImagem/1 SuiriFamiliaVoz/1 SuiriFamiliaPiano/1")
        if (Build.VERSION.SDK_INT >= 30) append(" SuiriBio/1")
        append(" SuiriConta/1 SuiriGoogle/1 SuiriPush/1")
        val version = try { packageManager.getPackageInfo(packageName, 0).versionName }
            catch (_: PackageManager.NameNotFoundException) { null }
        if (version != null && version.matches(Regex("[0-9]{1,8}([.][0-9]{1,8}){2}"))) append(" SuiriFamiliaVersao/$version")
        append(if (sheets.supported) " SuiriCompose/1" else " SuiriRotinaCompat/1")
        append(" SuiriPlay/1 SuiriRotinaNativa/1 SuiriInterfaceLocal/1")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        content = FrameLayout(this)
        assistant = PersonalAssistant(this, web)
        assistant.receive(intent)
        alerts = Alerts(this, web)
        sheets = NativePanels(this, web)
        exports = DocumentExport(this, web)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            userAgentString += features()
        }
        try {
            ServiceWorkerController.getInstance().setServiceWorkerClient(LocalAssets(applicationContext.assets))
        } catch (_: UnsupportedOperationException) {
            // O cliente de navegação também intercepta os arquivos locais sem Service Worker.
        }
        web.webViewClient = Navigation()
        web.webChromeClient = Media()
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            content.setOnApplyWindowInsetsListener { view, insets ->
                val cutout = WindowInsets.Type.displayCutout()
                val system = WindowInsets.Type.systemBars() or cutout
                val ime = WindowInsets.Type.ime()
                val bars = insets.getInsetsIgnoringVisibility(if (fullScreen) cutout else system)
                val safe = Insets.max(bars, insets.getInsets(ime))
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
                WindowInsets.Builder(insets).setInsets(system or ime, Insets.NONE)
                    .setInsetsIgnoringVisibility(system, Insets.NONE).setDisplayCutout(null).build()
            }
        }
        setLocked(deviceLock())
        content.addView(ComposeView(this).apply {
            setContent {
                PersonalApp(web, sheets) {
                    if (Build.VERSION.SDK_INT >= 30) authenticateDevice(false)
                }
            }
        }, FrameLayout.LayoutParams(-1, -1))
        setContentView(content)
        onBackPressedDispatcher.addCallback(this, backCallback)
        content.requestApplyInsets()
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) openInitial(intent)
    }

    private inner class Navigation : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
            interfaceLocal(applicationContext.assets, request)

        override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
            pageGeneration++
            assistant.stop()
            sheets.clearSession()
            sheets.hideOffline()
            pianoScreen(false)
            pianoOpen = false
        }

        override fun onPageFinished(view: WebView, url: String?) {
            if (isSite(url)) sheets.sync()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame && isSite(request.url)) sheets.showOffline(request.url.toString())
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (!request.isForMainFrame || isSite(url)) return false
            val page = Uri.parse(view.url.orEmpty())
            if (url.scheme == "suiri-native" && isSite(page)) {
                nativeAction(url, page, request.hasGesture())
            } else if (url.scheme == "https" && (request.hasGesture() || (isSite(page) &&
                url.host in setOf("apbqjbrqwulgohcjkxae.supabase.co", "accounts.google.com")))) {
                try { startActivity(Intent(Intent.ACTION_VIEW, url)) }
                catch (_: ActivityNotFoundException) { message("Nenhum navegador disponível.") }
            }
            return true
        }
    }

    private fun nativeAction(url: Uri, page: Uri, gesture: Boolean) {
        when (url.host) {
            "google" -> chooseGoogle(url.getQueryParameter("nonce"))
            "biometria" -> if (gesture && !locked && Build.VERSION.SDK_INT >= 30) authenticateDevice(true)
            "ia-device" -> if (gesture && !locked && page.path == "/Suirifamilia/index.html") {
                try {
                    val data = DeviceMonitor.read(this).legacy()
                    if (!locked && isSite(web.url)) web.evaluateJavascript("window.suiriAiDevice?.($data)", null)
                } catch (_: Exception) { message("Não foi possível medir os recursos do aparelho.") }
            }
            "rotina-estado" -> sheets.readLegacy()
            "diagnostico" -> if (gesture && !locked) sheets.diagnostic()
            "rotina" -> if (gesture && !locked) sheets.openRoutine()
            "download-update" -> message("Atualize o aplicativo pela Google Play.")
            "voice" -> if (has(Manifest.permission.RECORD_AUDIO)) startVoice()
                else dictationPermission.launch(Manifest.permission.RECORD_AUDIO)
            "notifications" -> alerts.enable()
            "reminder" -> alerts.remind()
            "sync-alerts" -> alerts.sync()
            "clear-alerts" -> {
                alerts.clear()
                web.loadUrl(SITE + "index.html")
            }
            "piano-fullscreen" -> if (page.path == "/Suirifamilia/jogos.html") {
                pianoOpen = true
                pianoScreen(true)
            }
            "piano-exit-fullscreen" -> {
                pianoScreen(false)
                pianoOpen = page.path == "/Suirifamilia/jogos.html" && url.getQueryParameter("piano") == "1"
            }
            "speak-tour" -> sheets.readTour()
            "stop-tour" -> sheets.stopTour()
            "save-pdf", "save-drawing" -> exports.start(page.toString(), url.host == "save-drawing")
        }
    }

    private inner class Media : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            if (request.origin.toString() !in setOf(ORIGIN, "$ORIGIN/") || !isSite(web.url) ||
                camera != null || !request.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))) {
                request.deny()
            } else if (has(Manifest.permission.CAMERA)) request.grant(request.resources)
            else {
                camera = request
                cameraPermission.launch(Manifest.permission.CAMERA)
            }
        }

        override fun onPermissionRequestCanceled(request: PermissionRequest) {
            if (camera === request) camera = null
        }

        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            gallery?.onReceiveValue(null)
            gallery = callback
            try {
                chooseImage.launch("image/*")
            } catch (_: ActivityNotFoundException) {
                gallery = null
                callback.onReceiveValue(null)
                message("Galeria indisponível.")
            }
            return true
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        assistant.receive(intent)
        openInitial(intent)
    }

    private fun openInitial(intent: Intent?) {
        val callback = intent?.data
        if (callback?.scheme == "br.com.suirifamilia.app" && callback.host == "login-callback") {
            val code = callback.getQueryParameter("code")
            intent.data = null
            if (code != null && PersonalRules.oauthCode.matches(code)) {
                web.loadUrl(SITE + "index.html?code=" + Uri.encode(code))
                return
            }
            message("Login cancelado ou inválido.")
        }
        val screen = intent?.getStringExtra("suiri_tela")
        if (screen in PersonalRules.screens) web.loadUrl(SITE + "index.html#" + screen)
        else if (web.url == null) web.loadUrl(SITE)
    }

    private fun pianoScreen(enabled: Boolean) {
        if (fullScreen == enabled) return
        fullScreen = enabled
        if (Build.VERSION.SDK_INT >= 30) {
            WindowCompat.getInsetsController(window, window.decorView).apply {
                if (enabled) {
                    systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    hide(WindowInsetsCompat.Type.systemBars())
                } else {
                    show(WindowInsetsCompat.Type.systemBars())
                    systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
                }
            }
            content.requestApplyInsets()
        } else {
            val decor = window.decorView
            if (enabled) {
                previousFlags = decor.systemUiVisibility
                decor.systemUiVisibility = previousFlags or View.SYSTEM_UI_FLAG_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            } else decor.systemUiVisibility = previousFlags
        }
    }

    internal fun has(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
    internal fun message(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    private fun startVoice() {
        val request = RecognizerIntent.ACTION_RECOGNIZE_SPEECH
        val voice = Intent(request)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR").putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Diga o gasto ou a entrada")
        try { dictation.launch(voice) }
        catch (_: ActivityNotFoundException) { message("Reconhecimento de voz indisponível. Use o ditado do teclado.") }
    }

    private val microphone = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        assistant.permission(!locked && granted)
    }

    internal fun requestAssistantMic() = microphone.launch(Manifest.permission.RECORD_AUDIO)

    private val dictationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted && !locked && isSite(web.url)) startVoice()
        else if (!granted) message("Autorize o microfone nas configurações do Android para ditar.")
    }

    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        camera?.let { if (granted && !locked && isSite(web.url)) it.grant(it.resources) else it.deny() }
        camera = null
    }

    private val chooseImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val callback = gallery
        gallery = null
        callback?.onReceiveValue(uri?.takeIf { it.scheme == "content" }?.let { arrayOf(it) })
    }

    private val dictation = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == RESULT_OK && isSite(web.url)) {
            val phrase = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
                ?: return@registerForActivityResult
            web.evaluateJavascript("if (!document.getElementById('modal-registro-rapido-financas')?.classList.contains('oculto')) " +
                "window.processarTextoTranscrito?.(" + JSONObject.quote(phrase) + ")", null)
        }
    }

    private fun deviceLock() = Build.VERSION.SDK_INT >= 30 && getPreferences(MODE_PRIVATE).getBoolean("device_lock", false)

    private fun setLocked(value: Boolean) {
        locked = value
        sheets.lock(value)
    }

    @androidx.annotation.RequiresApi(30)
    private fun authenticateDevice(configure: Boolean) {
        if (prompting) return
        val enabled = deviceLock()
        val modes = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (getSystemService(BiometricManager::class.java)?.canAuthenticate(modes) != BiometricManager.BIOMETRIC_SUCCESS) {
            message("Configure o bloqueio do aparelho para continuar.")
            return
        }
        prompting = true
        val title = when {
            !configure -> "Desbloquear Suíri"
            enabled -> "Desativar bloqueio do Suíri"
            else -> "Ativar bloqueio do Suíri"
        }
        BiometricPrompt.Builder(this).setTitle(title).setAllowedAuthenticators(modes).build()
            .authenticate(CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    prompting = false
                    if (configure) {
                        getPreferences(MODE_PRIVATE).edit().putBoolean("device_lock", !enabled).apply()
                        message(if (enabled) "Bloqueio desativado" else "Bloqueio ativado")
                    }
                    setLocked(false)
                }
                override fun onAuthenticationError(code: Int, error: CharSequence) { prompting = false }
            })
    }

    override fun onResume() {
        super.onResume()
        foreground = true
        SuiriPush.foreground = true
        sheets.sync()
        if (locked && Build.VERSION.SDK_INT >= 30) authenticateDevice(false)
    }

    override fun onStop() {
        sheets.clearSession()
        if (deviceLock()) setLocked(true)
        assistant.stop()
        super.onStop()
    }

    override fun onPause() {
        sheets.stopTour()
        SuiriPush.foreground = false
        foreground = false
        super.onPause()
    }

    override fun onDestroy() {
        sheets.close()
        assistant.close()
        super.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        web.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    private val backCallback = object : OnBackPressedCallback(true) {
        override fun handleOnBackPressed() = goBack()
    }

    private fun systemBack() {
        backCallback.isEnabled = false
        try { onBackPressedDispatcher.onBackPressed() }
        finally { backCallback.isEnabled = true }
    }

    private fun goBack() {
        val generation = pageGeneration
        when {
            locked -> systemBack()
            sheets.back() -> Unit
            pianoOpen -> web.evaluateJavascript("(() => { const menu = document.getElementById('piano-configuracoes'); " +
                "if (menu?.open) menu.close(); else GerenciadorArcade.voltarAcao(); })()", null)
            sheets.hideOffline() -> if (web.canGoBack()) web.goBack() else web.loadUrl(SITE)
            else -> web.evaluateJavascript("window.SuiriRotinaNativa?.voltar?.()===true") { result ->
                if (result != "true" && generation == pageGeneration && !locked && foreground && !isFinishing && !isDestroyed) {
                    if (web.canGoBack()) web.goBack() else systemBack()
                }
            }
        }
    }
}
