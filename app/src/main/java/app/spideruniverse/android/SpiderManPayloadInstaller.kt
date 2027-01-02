package app.spideruniverse.android

import android.content.Context
import android.net.Uri
import android.os.StatFs
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.zip.ZipInputStream

/** Streams, verifies and atomically activates a SpiderMan payload archive. */
object SpiderManPayloadInstaller {
    private const val MANIFEST = "spiderman-payload-manifest.json"
    private const val PAYLOAD = "spiderman-dist"
    private const val MAX_MANIFEST_BYTES = 32L * 1024 * 1024
    private const val BUFFER_SIZE = 1024 * 1024

    fun install(context: Context, source: Uri, onProgress: (String) -> Unit) {
        val base = context.filesDir
        val staging = File(base, "$PAYLOAD.staging")
        val active = File(base, PAYLOAD)
        val backup = File(base, "$PAYLOAD.previous")
        deleteTree(staging)
        staging.mkdirs()
        try {
            val input = context.contentResolver.openInputStream(source)
                ?: error("Não foi possível abrir o pacote selecionado.")
            input.use { raw ->
                ZipInputStream(BufferedInputStream(raw, BUFFER_SIZE)).use { zip ->
                    val first = zip.nextEntry ?: error("Pacote ZIP vazio.")
                    require(first.name == MANIFEST && !first.isDirectory) {
                        "Manifesto ausente ou fora da posição esperada."
                    }
                    val manifest = JSONObject(String(zip.readBounded(MAX_MANIFEST_BYTES), Charsets.UTF_8))
                    zip.closeEntry()
                    require(manifest.optInt("format") == 1) { "Versão de manifesto não suportada." }
                    require(manifest.optString("source_commit") == "d51ea6d3c40bfc6a7b66c62e45a3d069be7e8ec9") {
                        "O pacote não corresponde à revisão fixada."
                    }
                    val records = manifest.getJSONArray("files")
                    val expected = LinkedHashMap<String, Pair<Long, String>>()
                    var totalBytes = 0L
                    for (i in 0 until records.length()) {
                        val item = records.getJSONObject(i)
                        val path = item.getString("path")
                        validatePath(path)
                        require(!expected.containsKey(path)) { "Caminho duplicado: $path" }
                        val size = item.getLong("size")
                        val hash = item.getString("sha256").lowercase()
                        require(size >= 0 && hash.matches(Regex("[0-9a-f]{64}"))) { "Manifesto inválido: $path" }
                        expected[path] = size to hash
                        totalBytes = Math.addExact(totalBytes, size)
                    }
                    require(expected.containsKey("index.html")) { "index.html ausente no manifesto." }
                    val usable = StatFs(base.absolutePath).availableBytes
                    require(usable > totalBytes + 128L * 1024 * 1024) {
                        "Espaço insuficiente. Necessário aproximadamente ${(totalBytes / (1024 * 1024)) + 128} MB livres."
                    }

                    val seen = HashSet<String>()
                    var entry = zip.nextEntry
                    while (entry != null) {
                        require(!entry.isDirectory) { "Diretórios explícitos não são permitidos." }
                        val path = entry.name
                        validatePath(path)
                        val spec = expected[path] ?: error("Arquivo não declarado: $path")
                        require(seen.add(path)) { "Arquivo duplicado: $path" }
                        val destination = File(staging, path)
                        destination.parentFile?.mkdirs()
                        val digest = MessageDigest.getInstance("SHA-256")
                        var written = 0L
                        FileOutputStream(destination).use { output ->
                            val buffer = ByteArray(BUFFER_SIZE)
                            while (true) {
                                val count = zip.read(buffer)
                                if (count < 0) break
                                written += count
                                require(written <= spec.first) { "Tamanho excedido: $path" }
                                digest.update(buffer, 0, count)
                                output.write(buffer, 0, count)
                            }
                            output.fd.sync()
                        }
                        require(written == spec.first) { "Tamanho incorreto: $path" }
                        val actual = digest.digest().joinToString("") { "%02x".format(it) }
                        require(actual == spec.second) { "SHA-256 inválido: $path" }
                        onProgress("Verificados ${seen.size}/${expected.size} arquivos")
                        zip.closeEntry()
                        entry = zip.nextEntry
                    }
                    require(seen.size == expected.size) {
                        "Pacote incompleto: ${expected.size - seen.size} arquivos ausentes."
                    }
                    require(File(staging, "index.html").isFile) { "index.html não instalado." }
                }
            }
            deleteTree(backup)
            if (active.exists()) require(active.renameTo(backup)) { "Falha ao preservar a versão anterior." }
            if (!staging.renameTo(active)) {
                if (backup.exists()) backup.renameTo(active)
                error("Falha ao ativar a nova versão.")
            }
            deleteTree(backup)
            onProgress("Instalação concluída. Reinicie o jogo.")
        } catch (failure: Throwable) {
            deleteTree(staging)
            throw failure
        }
    }

    private fun validatePath(path: String) {
        require(path.isNotBlank() && !path.startsWith("/") && !path.startsWith("\\") &&
            !path.contains('\\') && path.split('/').none { it.isBlank() || it == "." || it == ".." } &&
            !Regex("^[A-Za-z]:").containsMatchIn(path)) { "Caminho inseguro: $path" }
    }

    private fun ZipInputStream.readBounded(limit: Long): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(16 * 1024)
        var count = 0L
        while (true) {
            val n = read(buffer)
            if (n < 0) break
            count += n
            require(count <= limit) { "Manifesto excede o limite." }
            out.write(buffer, 0, n)
        }
        return out.toByteArray()
    }

    private fun deleteTree(file: File) {
        if (!file.exists()) return
        if (file.isDirectory) file.listFiles()?.forEach(::deleteTree)
        file.delete()
    }
}
