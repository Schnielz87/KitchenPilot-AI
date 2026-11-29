package de.kitchenpilot.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.spec.RSAPublicKeySpec;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * „Mit ChatGPT anmelden“ nach OpenAIs Ablauf für Open-Source-/lokal laufende Apps
 * (developers.openai.com/siwc/token-sharing-open-source): OAuth 2.0 Authorization Code + PKCE,
 * dynamische Client-Registrierung, Rückruf über 127.0.0.1 (Loopback) im Gerät.
 * Gleicher Ablauf wie in der Mathe- und Englisch-App (inkl. Netzwerk-Wiederholung während der Browser vorne ist).
 * Zugangsdaten AES-GCM-verschlüsselt (Android Keystore), nie im Klartext und nicht in Backups.
 */
@CapacitorPlugin(name = "KpChatGpt")
public class KpChatGptPlugin extends Plugin {
    static final String APP_NAME = "KitchenPilot AI";
    static final String APP_RETURN = "kitchenpilot://auth-done";
    static final String ISSUER = "https://auth.openai.com";
    static final String AUTHORIZE = "https://auth.openai.com/api/accounts/authorize";
    static final String TOKEN = "https://auth.openai.com/api/accounts/oauth/token";
    static final String REVOKE = "https://auth.openai.com/api/accounts/oauth/revoke";
    static final String JWKS = "https://auth.openai.com/.well-known/jwks.json";
    static final String RESOURCE = "https://api.openai.com/v1";
    static final String SCOPES = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
    static final String KEY_CREDS = "chatgpt_credentials";
    static final String KEY_CLIENT = "chatgpt_client_id";
    static final String KEY_HOST = "chatgpt_host_id";

    private volatile String phase = "signedOut";
    private volatile String error = "";
    private volatile Thread pending;
    private final Object refreshLock = new Object();

    @Override
    public void load() {
        if (creds() != null) phase = "signedIn";
    }

    private Context ctx() { return getContext(); }
    private JSONObject creds() {
        String s = KpSecurePlugin.getSecret(ctx(), KEY_CREDS);
        try { return s == null ? null : new JSONObject(s); } catch (Exception e) { return null; }
    }
    private String plain(String k) { return ctx().getSharedPreferences("kp_chatgpt", Context.MODE_PRIVATE).getString(k, null); }
    private void putPlain(String k, String v) { ctx().getSharedPreferences("kp_chatgpt", Context.MODE_PRIVATE).edit().putString(k, v).apply(); }
    private String hostId() {
        String h = plain(KEY_HOST);
        if (h == null) { h = "urn:uuid:" + UUID.randomUUID(); putPlain(KEY_HOST, h); }
        return h;
    }

    private JSObject statusObj() {
        JSObject r = new JSObject();
        r.put("phase", phase);
        r.put("error", error);
        JSONObject c = creds();
        r.put("email", c == null ? "" : c.optString("email"));
        r.put("welcomeShown", "1".equals(plain("welcome_shown")));
        return r;
    }

    private void setPhase(String p, String err) {
        phase = p; error = err == null ? "" : err;
        notifyListeners("change", statusObj());
    }

    @PluginMethod
    public void status(PluginCall call) { call.resolve(statusObj()); }

    @PluginMethod
    public void markWelcomeShown(PluginCall call) { putPlain("welcome_shown", "1"); call.resolve(); }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (pending != null) pending.interrupt();
        setPhase("inProgress", "");
        pending = new Thread(() -> {
            try {
                JSONObject c = runFlow();
                setPhase("signedIn", "");
            } catch (InterruptedException e) {
                // abgebrochen
            } catch (IOException e) {
                setPhase("error", "Keine Verbindung zu OpenAI. Bitte Internet prüfen und erneut versuchen.");
            } catch (Exception e) {
                setPhase("error", e.getMessage() == null ? "Anmeldung fehlgeschlagen" : e.getMessage());
            }
        });
        pending.start();
        call.resolve(statusObj());
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        if (pending != null) pending.interrupt();
        setPhase(creds() != null ? "signedIn" : "signedOut", "");
        call.resolve(statusObj());
    }

    private JSONObject runFlow() throws Exception {
        String savedClient = plain(KEY_CLIENT);
        JSONObject previous = creds();
        String state = random(24), nonce = random(24), verifier = random(48);
        String challenge = b64url(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        try (ServerSocket srv = openServer()) {
            String redirect = "http://127.0.0.1:" + srv.getLocalPort() + "/auth/callback";
            Map<String, String> params = new LinkedHashMap<>();
            params.put("client_id", savedClient != null ? savedClient : "dynamic_agent_client");
            params.put("ext_agent_host_id", hostId());
            params.put("response_type", "code");
            params.put("redirect_uri", redirect);
            params.put("scope", SCOPES);
            params.put("resource", RESOURCE);
            params.put("state", state);
            params.put("nonce", nonce);
            params.put("code_challenge_method", "S256");
            params.put("code_challenge", challenge);
            if (savedClient == null) params.put("agent_name_hint", APP_NAME);
            if (previous != null) { params.put("id_token_hint", previous.optString("idToken")); params.put("login_hint", previous.optString("email")); }
            Uri.Builder b = Uri.parse(AUTHORIZE).buildUpon();
            for (Map.Entry<String, String> e : params.entrySet()) b.appendQueryParameter(e.getKey(), e.getValue());
            Intent i = new Intent(Intent.ACTION_VIEW, b.build()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx().startActivity(i);

            Map<String, String> q = awaitCallback(srv);
            if (!state.equals(q.get("state"))) throw new Exception("Sicherheitsprüfung fehlgeschlagen (state).");
            if (q.containsKey("error")) throw new Exception("access_denied".equals(q.get("error")) ? "Anmeldung abgelehnt oder ChatGPT-Abo-Nutzung nicht erlaubt." : "OpenAI meldet: " + q.get("error"));
            String code = q.get("code");
            if (code == null) throw new Exception("Kein Autorisierungscode erhalten.");
            String issued = q.get("client_id");
            String clientId;
            if (savedClient == null) { if (issued == null) throw new Exception("Registrierung unvollständig (keine client_id)."); clientId = issued; }
            else if (issued != null && !issued.equals(savedClient)) throw new Exception("Unerwartete client_id – Anmeldung verworfen.");
            else clientId = savedClient;

            Map<String, String> form = new LinkedHashMap<>();
            form.put("grant_type", "authorization_code"); form.put("client_id", clientId); form.put("code", code);
            form.put("code_verifier", verifier); form.put("redirect_uri", redirect); form.put("resource", RESOURCE);
            JSONObject tokens = withRetry(120_000, () -> post(TOKEN, form));
            String idToken = tokens.optString("id_token");
            if (idToken.isEmpty()) throw new Exception("Kein ID-Token erhalten.");
            JSONObject jwks = withRetry(120_000, () -> new JSONObject(get(JWKS)));
            JSONObject claims = verifyIdToken(idToken, clientId, nonce, jwks);
            List<String> scopes = Arrays.asList(tokens.optString("scope").split(" "));
            if (!scopes.contains("chatgpt.tokens.use.direct")) throw new Exception("Die Nutzung Ihres ChatGPT-Abos wurde nicht freigegeben.");
            JSONObject c = new JSONObject();
            c.put("email", claims.optString("email", "ChatGPT-Konto"));
            c.put("subject", claims.getString("sub"));
            c.put("clientId", clientId);
            c.put("idToken", idToken);
            c.put("accessToken", tokens.getString("access_token"));
            c.put("refreshToken", tokens.getString("refresh_token"));
            c.put("expiresAt", System.currentTimeMillis() + tokens.optLong("expires_in", 3600) * 1000);
            if (previous != null && savedClient != null && !previous.optString("subject").equals(c.getString("subject"))) throw new Exception("Anderes Konto als erwartet.");
            putPlain(KEY_CLIENT, clientId);
            KpSecurePlugin.putSecret(ctx(), KEY_CREDS, c.toString());
            return c;
        }
    }

    private ServerSocket openServer() throws IOException {
        InetAddress lo = InetAddress.getByName("127.0.0.1");
        ServerSocket s;
        try { s = new ServerSocket(1455, 4, lo); } catch (IOException e) { s = new ServerSocket(0, 4, lo); }
        s.setSoTimeout(5 * 60 * 1000);
        return s;
    }

    private Map<String, String> awaitCallback(ServerSocket server) throws Exception {
        while (true) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
            Socket s;
            try { s = server.accept(); } catch (SocketTimeoutException e) { throw new Exception("Zeitüberschreitung bei der Anmeldung."); }
            try (Socket sock = s) {
                BufferedReader r = new BufferedReader(new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8));
                String line = r.readLine();
                if (line == null) continue;
                String[] parts = line.split(" ");
                if (parts.length < 2) continue;
                String path = parts[1];
                OutputStream out = sock.getOutputStream();
                if (!path.startsWith("/auth/callback")) { out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes()); continue; }
                String html = "<html><head><meta name=viewport content='width=device-width'></head><body style='font-family:sans-serif;text-align:center;padding:40px'>"
                    + "<h2>Fertig!</h2><p>Sie können jetzt zu <b>" + APP_NAME + "</b> zurückkehren.</p><p><a href='" + APP_RETURN + "'>Zurück zur App</a></p></body></html>";
                byte[] body = html.getBytes(StandardCharsets.UTF_8);
                out.write(("HTTP/1.1 302 Found\r\nLocation: " + APP_RETURN + "\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                out.write(body);
                out.flush();
                Map<String, String> q = new HashMap<>();
                int idx = path.indexOf('?');
                if (idx >= 0) for (String kv : path.substring(idx + 1).split("&")) {
                    int eq = kv.indexOf('=');
                    if (eq > 0) q.put(URLDecoder.decode(kv.substring(0, eq), "UTF-8"), URLDecoder.decode(kv.substring(eq + 1), "UTF-8"));
                }
                return q;
            }
        }
    }

    /** Gültiges Access-Token, bei Bedarf über das Refresh-Token erneuert. */
    @PluginMethod
    public void accessToken(PluginCall call) {
        new Thread(() -> {
            try {
                String t = currentToken();
                JSObject r = new JSObject();
                r.put("accessToken", t);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        }).start();
    }

    private String currentToken() throws Exception {
        synchronized (refreshLock) {
            JSONObject c = creds();
            if (c == null) throw new Exception("Bitte zuerst mit ChatGPT anmelden.");
            if (c.getLong("expiresAt") - 60_000 > System.currentTimeMillis()) return c.getString("accessToken");
            JSONObject tokens;
            try {
                Map<String, String> form = new LinkedHashMap<>();
                form.put("grant_type", "refresh_token"); form.put("client_id", c.getString("clientId"));
                form.put("refresh_token", c.getString("refreshToken")); form.put("resource", RESOURCE);
                tokens = withRetry(30_000, () -> post(TOKEN, form));
            } catch (IOException e) {
                throw new Exception("Keine Verbindung zu OpenAI. Bitte Internet prüfen.");
            } catch (Exception e) {
                KpSecurePlugin.putSecret(ctx(), KEY_CREDS, null);
                setPhase("error", "Sitzung abgelaufen – bitte erneut mit ChatGPT anmelden.");
                throw new Exception("Sitzung abgelaufen – bitte erneut mit ChatGPT anmelden.");
            }
            if (!tokens.optString("access_token").isEmpty()) c.put("accessToken", tokens.getString("access_token"));
            if (!tokens.optString("refresh_token").isEmpty()) c.put("refreshToken", tokens.getString("refresh_token"));
            c.put("expiresAt", System.currentTimeMillis() + tokens.optLong("expires_in", 3600) * 1000);
            KpSecurePlugin.putSecret(ctx(), KEY_CREDS, c.toString());
            return c.getString("accessToken");
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        new Thread(() -> {
            JSONObject c = creds();
            if (c != null) {
                try {
                    Map<String, String> form = new LinkedHashMap<>();
                    form.put("token", c.getString("refreshToken")); form.put("token_type_hint", "refresh_token"); form.put("client_id", c.getString("clientId"));
                    post(REVOKE, form);
                } catch (Exception ignored) { }
            }
            try { KpSecurePlugin.putSecret(ctx(), KEY_CREDS, null); } catch (Exception ignored) { }
            setPhase("signedOut", "");
            call.resolve(statusObj());
        }).start();
    }

    // ------------------------------------------------------------ HTTP, Prüfung, Hilfen
    interface Io<T> { T run() throws Exception; }

    private <T> T withRetry(long maxMs, Io<T> block) throws Exception {
        long deadline = System.currentTimeMillis() + maxMs;
        while (true) {
            try { return block.run(); }
            catch (IOException e) {
                if (System.currentTimeMillis() > deadline) throw new IOException("Keine Verbindung zu OpenAI.");
                Thread.sleep(2000);
            }
        }
    }

    private static String readAll(InputStream in) throws IOException {
        if (in == null) return "";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
        return sb.toString();
    }

    private static String get(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        if (c.getResponseCode() >= 400) throw new IOException("HTTP " + c.getResponseCode());
        return readAll(c.getInputStream());
    }

    private static JSONObject post(String url, Map<String, String> form) throws Exception {
        StringBuilder body = new StringBuilder();
        for (Map.Entry<String, String> e : form.entrySet()) {
            if (body.length() > 0) body.append('&');
            body.append(URLEncoder.encode(e.getKey(), "UTF-8")).append('=').append(URLEncoder.encode(e.getValue(), "UTF-8"));
        }
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("POST"); c.setDoOutput(true); c.setConnectTimeout(20000); c.setReadTimeout(30000);
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        int code = c.getResponseCode();
        String text = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
        if (code >= 400) throw new Exception("Token-Anfrage fehlgeschlagen (" + code + ").");
        return text.isEmpty() ? new JSONObject() : new JSONObject(text);
    }

    /** Prüft Signatur (RS256 gegen OpenAIs JWKS), Aussteller, Empfänger, Ablauf und nonce. */
    private static JSONObject verifyIdToken(String token, String clientId, String nonce, JSONObject jwks) throws Exception {
        String[] p = token.split("\\.");
        if (p.length != 3) throw new Exception("Ungültiges ID-Token");
        JSONObject header = new JSONObject(new String(b64decode(p[0]), StandardCharsets.UTF_8));
        JSONObject claims = new JSONObject(new String(b64decode(p[1]), StandardCharsets.UTF_8));
        if (!"RS256".equals(header.optString("alg"))) throw new Exception("Nicht unterstützter Token-Algorithmus");
        JSONArray keys = jwks.getJSONArray("keys");
        JSONObject jwk = null;
        for (int i = 0; i < keys.length(); i++) if (header.optString("kid").equals(keys.getJSONObject(i).optString("kid"))) jwk = keys.getJSONObject(i);
        if (jwk == null) throw new Exception("Signaturschlüssel nicht gefunden");
        PublicKey pub = KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(new BigInteger(1, b64decode(jwk.getString("n"))), new BigInteger(1, b64decode(jwk.getString("e")))));
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initVerify(pub);
        sig.update((p[0] + "." + p[1]).getBytes(StandardCharsets.US_ASCII));
        if (!sig.verify(b64decode(p[2]))) throw new Exception("ID-Token-Signatur ungültig");
        if (!ISSUER.equals(claims.optString("iss"))) throw new Exception("Falscher Aussteller");
        Object aud = claims.opt("aud");
        boolean audOk = false;
        if (aud instanceof JSONArray) { for (int i = 0; i < ((JSONArray) aud).length(); i++) if (clientId.equals(((JSONArray) aud).optString(i))) audOk = true; }
        else if (aud instanceof String) audOk = clientId.equals(aud);
        if (!audOk) throw new Exception("ID-Token für falschen Empfänger");
        if (claims.optLong("exp") * 1000 < System.currentTimeMillis() - 60_000) throw new Exception("ID-Token abgelaufen");
        if (!nonce.equals(claims.optString("nonce"))) throw new Exception("Sicherheitsprüfung fehlgeschlagen (nonce).");
        return claims;
    }

    private static String random(int bytes) { byte[] b = new byte[bytes]; new SecureRandom().nextBytes(b); return b64url(b); }
    private static String b64url(byte[] b) { return Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING); }
    private static byte[] b64decode(String s) { return Base64.decode(s, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING); }
}
