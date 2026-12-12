package br.com.suirifamilia.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class ConteudoLocal {
    private static final String HOST = "fisaroamazon-arch.github.io";
    private static final String PUBLICO = "/Suirifamilia/";
    static final String CAMINHO = "/suiri-familia-app/";
    static final String SITE = "https://" + HOST + PUBLICO;
    static final String RAIZ = "https://" + HOST + CAMINHO;
    private static final Pattern TRECHO = Pattern.compile("bytes=(\\d*)-(\\d*)");
    private final AssetManager assets;

    ConteudoLocal(Context contexto) {
        assets = contexto.getAssets();
    }

    private static boolean mesmoHost(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) &&
                (uri.getPort() == -1 || uri.getPort() == 443);
    }

    static boolean local(Uri uri) {
        return mesmoHost(uri) && uri.getPath() != null && uri.getPath().startsWith(CAMINHO);
    }

    static Uri paginaLocal(Uri uri) {
        if (!mesmoHost(uri) || uri.getPath() == null || !uri.getPath().startsWith(PUBLICO)) return null;
        String pagina = uri.getPath().substring(PUBLICO.length());
        if (!Arrays.asList("", "index.html", "jogos.html", "arte.html", "homem.html", "mulher.html").contains(pagina)) return null;
        return uri.buildUpon().path(CAMINHO + pagina).build();
    }

    WebResourceResponse responder(WebResourceRequest pedido) {
        Uri uri = pedido.getUrl();
        if (!local(uri)) return null;
        boolean cabecalho = "HEAD".equals(pedido.getMethod());
        if (!cabecalho && !"GET".equals(pedido.getMethod())) return erro(405, "Method Not Allowed");
        String arquivo = uri.getPath().substring(CAMINHO.length());
        if (arquivo.isEmpty()) arquivo = "index.html";
        for (String parte : arquivo.split("/", -1)) {
            if (parte.isEmpty() || parte.startsWith(".") || parte.indexOf('\\') >= 0 || parte.indexOf('\0') >= 0) {
                return erro(404, "Not Found");
            }
        }
        InputStream dados = null;
        try {
            dados = assets.open("site/" + arquivo, AssetManager.ACCESS_RANDOM);
            long tamanho = dados.available();
            String range = null;
            for (Map.Entry<String, String> cab : pedido.getRequestHeaders().entrySet()) {
                if ("Range".equalsIgnoreCase(cab.getKey())) range = cab.getValue();
            }
            long[] intervalo = range == null ? new long[]{0, tamanho - 1} : intervalo(range, tamanho);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Accept-Ranges", "bytes");
            if (intervalo == null) {
                dados.close();
                headers.put("Content-Range", "bytes */" + tamanho);
                return new WebResourceResponse("text/plain", "UTF-8", 416, "Range Not Satisfiable", headers, vazio());
            }
            long inicio = intervalo[0], fim = intervalo[1], quantidade = fim - inicio + 1;
            headers.put("Content-Length", Long.toString(quantidade));
            if (range != null) headers.put("Content-Range", "bytes " + inicio + "-" + fim + "/" + tamanho);
            if (cabecalho) {
                dados.close();
                dados = vazio();
            } else if (range != null) {
                if (dados.skip(inicio) != inicio) throw new IOException("Trecho incompleto");
                dados = new Trecho(dados, quantidade);
            }
            String tipo = mime(arquivo);
            String charset = tipo.startsWith("text/") || tipo.equals("application/json") ? "UTF-8" : null;
            return new WebResourceResponse(tipo, charset, range == null ? 200 : 206,
                    range == null ? "OK" : "Partial Content", headers, dados);
        } catch (IOException erro) {
            if (dados != null) try { dados.close(); } catch (IOException ignorado) { }
            return erro(404, "Not Found");
        }
    }

    private static long[] intervalo(String valor, long tamanho) {
        Matcher partes = TRECHO.matcher(valor);
        if (!partes.matches() || tamanho == 0) return null;
        try {
            String a = partes.group(1), b = partes.group(2);
            long inicio = a.isEmpty() ? Math.max(0, tamanho - Long.parseLong(b)) : Long.parseLong(a);
            long fim = a.isEmpty() || b.isEmpty() ? tamanho - 1 : Math.min(tamanho - 1, Long.parseLong(b));
            return inicio <= fim ? new long[]{inicio, fim} : null;
        } catch (NumberFormatException ignorado) {
            return null;
        }
    }

    private static String mime(String nome) {
        switch (nome.substring(nome.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "text/javascript";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "gif": return "image/gif";
            case "webp": return "image/webp";
            case "mp3": return "audio/mpeg";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "mp4": return "video/mp4";
            case "webm": return "video/webm";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "ttf": return "font/ttf";
            default: return "application/octet-stream";
        }
    }

    private static InputStream vazio() { return new ByteArrayInputStream(new byte[0]); }

    private static WebResourceResponse erro(int codigo, String razao) {
        return new WebResourceResponse("text/plain", "UTF-8", codigo, razao, null, vazio());
    }

    private static class Trecho extends FilterInputStream {
        private long restante;
        Trecho(InputStream stream, long tamanho) { super(stream); restante = tamanho; }
        @Override public int read() throws IOException {
            if (restante == 0) return -1;
            int valor = super.read();
            if (valor != -1) restante--;
            return valor;
        }
        @Override public int read(byte[] dados, int inicio, int quantidade) throws IOException {
            if (quantidade == 0) return 0;
            if (restante == 0) return -1;
            int lidos = super.read(dados, inicio, (int) Math.min(restante, quantidade));
            if (lidos > 0) restante -= lidos;
            return lidos;
        }
    }
}
