package app.spideruniverse.android

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream

/** Offline host. A complete payload may live in private app storage or APK assets. */
class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private lateinit var loadingBar: ProgressBar
    private var errorOverlay: View? = null
    private var installStatus: TextView? = null
    private val payloadPickerRequest = 7301

    companion object {
        private const val GAME_URL = "https://spideruniverse.local/index.html"
        private const val GAME_HOST = "spideruniverse.local"
        private val BG = Color.rgb(24, 21, 47)
        private const val ASSET_ROOT = "game/"
        private const val PAYLOAD_DIR = "spiderman-dist"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        enterImmersiveMode()
        buildShell()
        createGameView()
        val hasInstalledPayload = File(payloadRoot(), "index.html").isFile
        val hasBundledEntry = try {
            assets.open(ASSET_ROOT + "index.html").use { true }
        } catch (_: Exception) {
            false
        }
        if (!hasInstalledPayload && !hasBundledEntry) {
            showError("O pacote do jogo ainda não foi importado. Toque em INSTALAR PACOTE OFFLINE e selecione o arquivo spiderman-payload.zip.")
            return
        }
        if (savedInstanceState == null) {
            webView.loadUrl(GAME_URL)
        } else {
            val restored = webView.restoreState(savedInstanceState)
            if (restored == null || webView.url.isNullOrBlank()) webView.loadUrl(GAME_URL)
        }
    }

    private fun buildShell() {
        root = FrameLayout(this).apply {
            setBackgroundColor(BG)
            keepScreenOn = true
        }
        loadingBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            progressTintList = android.content.res.ColorStateList.valueOf(Color.rgb(255, 139, 121))
            indeterminateTintList = android.content.res.ColorStateList.valueOf(Color.rgb(255, 139, 121))
        }
        setContentView(root)
    }

    private fun mimeType(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
        "html", "htm" -> "text/html"
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "json", "map", "webmanifest" -> "application/json"
        "wasm" -> "application/wasm"
        "bin", "glb", "gltf", "pck" -> "application/octet-stream"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "svg" -> "image/svg+xml"
        "ico" -> "image/x-icon"
        "mp3" -> "audio/mpeg"
        "wav" -> "audio/wav"
        "woff" -> "font/woff"
        "woff2" -> "font/woff2"
        "ttf" -> "font/ttf"
        "otf" -> "font/otf"
        "txt" -> "text/plain"
        else -> "application/octet-stream"
    }

    private fun offlineResponse(code: Int, reason: String, message: String): WebResourceResponse =
        WebResourceResponse(
            "text/plain", "UTF-8", code, reason,
            mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff"),
            ByteArrayInputStream(message.toByteArray(Charsets.UTF_8))
        )

    private fun payloadRoot(): File = File(filesDir, PAYLOAD_DIR)

    private fun serveLocal(uri: Uri): WebResourceResponse {
        if (!uri.host.equals(GAME_HOST, ignoreCase = true)) {
            return offlineResponse(403, "Blocked", "Spideruniverse funciona somente com arquivos locais.")
        }
        val relative = (uri.path ?: "/index.html").removePrefix("/").ifBlank { "index.html" }
        val parts = relative.split('/')
        if (parts.any { it == ".." || it.isBlank() || it.contains('\\') }) {
            return offlineResponse(400, "Bad Request", "Caminho de recurso inválido.")
        }
        return try {
            val installedRoot = payloadRoot()
            val installedIndex = File(installedRoot, "index.html")
            val installed = if (installedIndex.isFile) File(installedRoot, relative) else null
            if (installed != null) {
                val canonicalRoot = installedRoot.canonicalFile
                val canonicalFile = installed.canonicalFile
                if (!canonicalFile.toPath().startsWith(canonicalRoot.toPath()) || !canonicalFile.isFile) {
                    return offlineResponse(404, "Not Found", "Recurso local ausente: $relative")
                }
                WebResourceResponse(
                    mimeType(relative),
                    if (relative.endsWith(".js") || relative.endsWith(".css") || relative.endsWith(".html") || relative.endsWith(".json") || relative.endsWith(".svg") || relative.endsWith(".txt") || relative.endsWith(".mjs")) "UTF-8" else null,
                    200, "OK",
                    mapOf("Cache-Control" to "no-cache", "Access-Control-Allow-Origin" to "https://spideruniverse.local"),
                    FileInputStream(canonicalFile)
                )
            } else {
                val input = assets.open(ASSET_ROOT + relative)
                WebResourceResponse(
                    mimeType(relative),
                    if (relative.endsWith(".js") || relative.endsWith(".css") || relative.endsWith(".html") || relative.endsWith(".json") || relative.endsWith(".svg") || relative.endsWith(".txt") || relative.endsWith(".mjs")) "UTF-8" else null,
                    200, "OK",
                    mapOf("Cache-Control" to "no-cache", "Access-Control-Allow-Origin" to "https://spideruniverse.local"),
                    input
                )
            }
        } catch (_: Exception) {
            offlineResponse(404, "Not Found", "Arquivo local ausente: $relative. Instale o pacote completo do jogo em armazenamento privado ou recompile o APK.")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createGameView() {
        webView = WebView(this).apply {
            setBackgroundColor(BG)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isFocusable = true
            isFocusableInTouchMode = true
            keepScreenOn = true
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                javaScriptCanOpenWindowsAutomatically = false
                setSupportMultipleWindows(false)
                loadsImagesAutomatically = true
                blockNetworkImage = false
                allowFileAccess = false
                allowContentAccess = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                useWideViewPort = true
                loadWithOverviewMode = false
                mediaPlaybackRequiresUserGesture = true
                cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
                    serveLocal(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    !request.url.host.equals(GAME_HOST, ignoreCase = true)

                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                    hideError()
                    loadingBar.setVisibility(View.VISIBLE)
                    loadingBar.isIndeterminate = true
                }

                override fun onPageFinished(view: WebView, url: String) {
                    loadingBar.setVisibility(View.GONE)
                    hideError()
                }

                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                    if (request.isForMainFrame) {
                        loadingBar.setVisibility(View.GONE)
                        showError("Não foi possível abrir os arquivos locais do jogo. Verifique se o pacote Android foi instalado por completo.")
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView, newProgress: Int) {
                    if (newProgress >= 100) loadingBar.setVisibility(View.GONE)
                    else {
                        loadingBar.setVisibility(View.VISIBLE)
                        loadingBar.isIndeterminate = false
                        loadingBar.progress = newProgress
                    }
                }
            }
        }

        root.addView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        root.addView(loadingBar, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            dp(3),
            Gravity.TOP
        ))
    }

    private fun showError(message: String) {
        hideError()
        val panel = FrameLayout(this).apply {
            setBackgroundColor(BG)
            isClickable = true
            isFocusable = true
        }
        val content = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(28), dp(28), dp(28))
        }
        val title = TextView(this).apply {
            text = "SPIDERUNIVERSE"
            textSize = 25f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            letterSpacing = 0.16f
        }
        val detail = TextView(this).apply {
            text = message
            textSize = 15f
            setTextColor(Color.rgb(220, 216, 232))
            gravity = Gravity.CENTER
            setPadding(0, dp(18), 0, dp(24))
        }
        val retry = TextView(this).apply {
            text = "TENTAR NOVAMENTE"
            textSize = 14f
            setTextColor(Color.rgb(24, 21, 47))
            gravity = Gravity.CENTER
            setPadding(dp(26), dp(15), dp(26), dp(15))
            setBackgroundColor(Color.rgb(255, 177, 140))
            isClickable = true
            isFocusable = true
            setOnClickListener {
                hideError()
                webView.loadUrl(GAME_URL)
            }
        }
        installStatus = detail
        val install = TextView(this).apply {
            text = "INSTALAR PACOTE OFFLINE"
            textSize = 14f
            setTextColor(Color.rgb(24, 21, 47))
            gravity = Gravity.CENTER
            setPadding(dp(26), dp(15), dp(26), dp(15))
            setBackgroundColor(Color.rgb(132, 220, 255))
            isClickable = true
            isFocusable = true
            setOnClickListener { choosePayloadArchive() }
        }
        content.addView(title)
        content.addView(detail)
        content.addView(install, android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
        ))
        content.addView(retry, android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(12) })
        panel.addView(content, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        errorOverlay = panel
        root.addView(panel, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
    }

    private fun choosePayloadArchive() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream", "application/x-zip-compressed"))
        }
        startActivityForResult(intent, payloadPickerRequest)
    }

    @Deprecated("Deprecated in Android API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != payloadPickerRequest || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        installStatus?.text = "Verificando e instalando o pacote. Não feche o aplicativo."
        Thread {
            try {
                SpiderManPayloadInstaller.install(this, uri) { message ->
                    runOnUiThread { installStatus?.text = message }
                }
                runOnUiThread {
                    installStatus?.text = "Pacote instalado. Toque em TENTAR NOVAMENTE."
                }
            } catch (failure: Throwable) {
                runOnUiThread {
                    installStatus?.text = "Falha na instalação: ${failure.message ?: "erro desconhecido"}"
                }
            }
        }.start()
    }

    private fun hideError() {
        errorOverlay?.let { root.removeView(it) }
        errorOverlay = null
    }

    private fun enterImmersiveMode() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        )
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersiveMode()
    }

    @Deprecated("Deprecated in Android API")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        if (::webView.isInitialized) webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onPause() {
        if (::webView.isInitialized) webView.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) webView.onResume()
        enterImmersiveMode()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            root.removeView(webView)
            webView.stopLoading()
            webView.webChromeClient = null
            webView.webViewClient = WebViewClient()
            webView.destroy()
        }
        super.onDestroy()
    }
}
