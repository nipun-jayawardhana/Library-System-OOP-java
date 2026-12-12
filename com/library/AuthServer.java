package com.library;

import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.util.concurrent.CountDownLatch;
import java.security.*;
import java.time.Instant;
import java.util.*;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** Local library API: durable records, password-protected accounts and server-enforced permissions. */
public final class AuthServer {
    private final Path file;
    private Properties db = new Properties();
    private final Map<String, Session> sessions = new HashMap<>();
    private final Map<String, Bucket> attempts = new HashMap<>();
    private final SecureRandom random = new SecureRandom();
    private record Session(String email, long expires) {}
    private record Bucket(int count, long until) {}
    private static final class Problem extends RuntimeException {
        private static final long serialVersionUID = 1L;
        final int status;
        Problem(int status, String message) { super(message); this.status = status; }
    }

    private AuthServer(Path file) throws IOException {
        this.file = file.toAbsolutePath();
        if (Files.exists(file)) try (InputStream in = Files.newInputStream(file)) { db.load(in); }
        // Move legacy account keys into their own namespace without losing hashes.
        if (!db.containsKey("schema.version")) {
            for (String email : new HashSet<>(db.stringPropertyNames())) {
                if (email.matches("[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}") && db.getProperty(email).matches("[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+")) {
                    db.setProperty("account." + email, db.getProperty(email));
                    db.remove(email);
                }
            }
            db.setProperty("schema.version", "2");
        }
        for (String key : new HashSet<>(db.stringPropertyNames())) {
            if (key.startsWith("account.")) {
                String email = key.substring(8);
                ensureMember(email, email.substring(0, email.indexOf('@')));
            }
        }
        if (!db.containsKey("catalog.initialized")) seed();
        save();
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        Path stateFile = (args.length > 1 ? Path.of(args[1]) : Path.of("data", "accounts.properties")).toAbsolutePath();
        Files.createDirectories(stateFile.getParent());
        // Hold this lock for the server lifetime, before loading or changing records.
        try (FileChannel guard = FileChannel.open(stateFile.resolveSibling(stateFile.getFileName() + ".lock"), StandardOpenOption.CREATE, StandardOpenOption.WRITE);
             FileLock lock = guard.tryLock()) {
        if (lock == null) throw new IOException("This library data file is already in use. Keep only one backend running.");
        AuthServer app = new AuthServer(stateFile);
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8080;
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/api/", app::handle);
        server.start();
        System.out.println("Account backend running at http://localhost:" + server.getAddress().getPort());
        new CountDownLatch(1).await();
        }
    }

    private synchronized void handle(HttpExchange ex) throws IOException {
        Properties before = new Properties(); before.putAll(db);
        boolean committed = false;
        try {
            ex.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
            String route = ex.getRequestURI().getPath().substring(5);
            String method = ex.getRequestMethod();
            if (method.equals("GET") && route.equals("session")) { reply(ex, 200, userJson(session(ex).email()), true); return; }
            if (method.equals("GET") && route.equals("library")) {
                Session user = session(ex); reply(ex, 200, libraryJson(user.email()), true); return;
            }
            require(method.equals("POST"), 405, "Method not allowed.");
            String origin = ex.getRequestHeaders().getFirst("Origin");
            String configured = System.getenv().getOrDefault("APP_ORIGIN", "http://localhost:3000");
            require(origin != null && (origin.equals(configured) || configured.equals("http://localhost:3000") && origin.equals("http://127.0.0.1:3000")), 403, "Origin not allowed.");
            if (route.equals("logout")) { sessions.remove(cookie(ex)); setCookie(ex, "", 0); reply(ex, 200, "Signed out.", false); return; }
            Map<String, String> fields = fields(ex);
            if (Set.of("register", "login", "forgot", "reset-password").contains(route)) {
                rate("ip:" + ex.getRemoteAddress().getAddress().getHostAddress(), 60);
                String email = fields.getOrDefault("email", "").trim().toLowerCase(Locale.ROOT);
                if (!route.equals("reset-password")) {
                    require(email.length() <= 254 && email.matches("[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"), 400, "Enter a valid email address.");
                    if (route.equals("login")) checkRate("login:" + email, 8);
                    else rate(route + ":" + email, 5);
                }
                switch (route) {
                    case "register" -> {
                        String password = password(fields), name = text(fields, "name", 100);
                        String memberType = fields.getOrDefault("memberType", "student");
                        require(memberType.equals("student") || memberType.equals("staff"), 400, "Choose student or staff registration.");
                        require(!db.containsKey("account." + email), 409, "This email is already registered. Please sign in.");
                        db.setProperty("account." + email, passwordHash(password)); ensureMember(email, name);
                        if (memberType.equals("staff")) db.setProperty("member." + memberId(email) + ".requestedType", "staff");
                        save(); committed = true;
                        signIn(ex, email);
                    }
                    case "login" -> {
                        String password = password(fields), stored = db.getProperty("account." + email);
                        String[] parts = stored == null ? null : stored.split(":");
                        String candidate = hash(password, parts == null ? new byte[16] : Base64.getDecoder().decode(parts[0]));
                        if (parts == null || !MessageDigest.isEqual(candidate.getBytes(StandardCharsets.UTF_8), parts[1].getBytes(StandardCharsets.UTF_8))) {
                            rate("login:" + email, 8);
                            throw new Problem(401, "Email or password is incorrect.");
                        }
                        attempts.remove("login:" + email);
                        signIn(ex, email);
                    }
                    case "forgot" -> {
                        if (db.containsKey("account." + email)) { sendToken(email, "reset"); save(); committed = true; }
                        reply(ex, 200, "If the account is eligible, a message has been created. " + deliveryHint(), false);
                    }
                    case "reset-password" -> {
                        String key = "token." + digest(text(fields, "token", 100)), stored = db.getProperty(key);
                        require(stored != null, 400, "This link is invalid or has already been used.");
                        String[] values = stored.split("\\|", 3);
                        String purpose = "reset";
                        require(values[0].equals(purpose) && Long.parseLong(values[1]) >= now(), 400, "This link is invalid or expired. Request a new email.");
                        String owner = values[2];
                        if (purpose.equals("reset")) db.setProperty("account." + owner, passwordHash(password(fields)));
                        db.remove(key);
                        if (purpose.equals("reset")) {
                            db.entrySet().removeIf(entry -> entry.getKey().toString().startsWith("token.") && entry.getValue().toString().endsWith("|" + owner) && entry.getValue().toString().startsWith("reset|"));
                            sessions.entrySet().removeIf(entry -> entry.getValue().email().equals(owner));
                        }
                        save(); committed = true; reply(ex, 200, "Password updated. Sign in with your new password.", false);
                    }
                    default -> throw new Problem(404, "Not found.");
                }
                return;
            }
            Session user = session(ex); String email = user.email();
            switch (route) {
                case "items" -> {
                    admin(email); String id = identifier(fields, "itemId");
                    require(!db.containsKey("item." + id + ".type"), 409, "Item ID already exists.");
                    String type = text(fields, "type", 20);
                    require(type.equals("book") || type.equals("magazine"), 400, "Choose book or magazine.");
                    String p = "item." + id + ".";
                    db.setProperty(p + "type", type); db.setProperty(p + "title", text(fields, "title", 200)); db.setProperty(p + "creator", text(fields, "creator", 200));
                    if (type.equals("book")) { db.setProperty(p + "isbn", text(fields, "isbn", 40)); db.setProperty(p + "pageCount", positive(fields, "pageCount")); }
                    else { db.setProperty(p + "issueNumber", positive(fields, "issueNumber")); db.setProperty(p + "publicationDate", text(fields, "publicationDate", 100)); }
                }
                case "members" -> {
                    admin(email); addMember(fields);
                }
                case "members/bulk" -> {
                    admin(email);
                    int count = Integer.parseInt(positive(fields, "count"));
                    require(count <= 50, 400, "Register between 1 and 50 members per batch.");
                    for (int index = 0; index < count; index++) {
                        Map<String, String> row = new HashMap<>();
                        for (String field : List.of("memberId", "name", "type")) row.put(field, fields.getOrDefault(index + "." + field, ""));
                        try { addMember(row); }
                        catch (Problem problem) { throw new Problem(problem.status, "Row " + (index + 1) + ": " + problem.getMessage() + " No members were added."); }
                    }
                }
                case "approve-staff" -> {
                    admin(email);
                    String id = identifier(fields, "memberId"), prefix = "member." + id + ".";
                    require(db.containsKey(prefix + "name"), 404, "Member not found.");
                    require("staff".equals(db.getProperty(prefix + "requestedType")), 409, "This member has no pending staff request.");
                    db.setProperty(prefix + "type", "staff"); db.remove(prefix + "requestedType");
                }
                case "borrow", "return" -> {
                    String member = identifier(fields, "memberId");
                    require(isAdmin(email) || member.equals(memberId(email)), 403, "You can only manage your own loans.");
                    String id = identifier(fields, "itemId");
                    require(db.containsKey("member." + member + ".name") && db.containsKey("item." + id + ".type"), 404, "Member or item not found.");
                    String loan = "loan." + id;
                    if (route.equals("borrow")) {
                        require(!db.containsKey(loan), 409, "This item is already borrowed.");
                        long count = db.stringPropertyNames().stream().filter(key -> key.startsWith("loan.") && db.getProperty(key).equals(member)).count();
                        int limit = db.getProperty("member." + member + ".type").equals("staff") ? 10 : 3;
                        require(count < limit, 409, "Borrow limit reached."); db.setProperty(loan, member);
                    } else { require(member.equals(db.getProperty(loan)), 409, "This item was not borrowed by this member."); db.remove(loan); }
                }
                case "reset" -> { admin(email); seed(); }
                default -> throw new Problem(404, "Not found.");
            }
            save(); committed = true; reply(ex, 200, libraryJson(email), true);
        } catch (Problem problem) {
            if (!committed) db = before;
            if (problem.status == 429) ex.getResponseHeaders().set("Retry-After", "900");
            reply(ex, problem.status, problem.getMessage(), false);
        } catch (IllegalArgumentException exception) { if (!committed) db = before; reply(ex, 400, "Invalid request.", false);
        } catch (Exception exception) {
            if (!committed) db = before; System.err.println("Library request failed: " + exception.getClass().getSimpleName());
            reply(ex, 503, "Unable to save data or deliver email. Check the backend configuration and try again.", false);
        } finally { ex.close(); }
    }

    private void ensureMember(String email, String name) {
        String p = "profile." + email + ".";
        if (!db.containsKey(p + "memberId")) {
            String id = "U" + UUID.randomUUID().toString().replace("-", "");
            db.setProperty(p + "memberId", id); db.setProperty("member." + id + ".name", name); db.setProperty("member." + id + ".type", "student");
        }
    }
    private void addMember(Map<String, String> fields) {
        String id = identifier(fields, "memberId");
        require(!db.containsKey("member." + id + ".name"), 409, "Member ID already exists.");
        String type = text(fields, "type", 20), name = text(fields, "name", 100);
        require(type.equals("student") || type.equals("staff"), 400, "Choose student or staff.");
        db.setProperty("member." + id + ".name", name); db.setProperty("member." + id + ".type", type);
    }
    private void seed() {
        Set<String> linked = new HashSet<>();
        db.stringPropertyNames().stream().filter(key -> key.startsWith("profile.") && key.endsWith(".memberId")).forEach(key -> linked.add(db.getProperty(key)));
        db.entrySet().removeIf(entry -> {
            String key = entry.getKey().toString();
            if (key.startsWith("item.") || key.startsWith("loan.")) return true;
            return key.startsWith("member.") && !linked.contains(key.substring(7, key.lastIndexOf('.')));
        });
        String[][] books = {{"B01", "Effective Java", "Joshua Bloch", "978-0134685991", "412"}, {"B02", "Clean Code", "Robert C. Martin", "978-0132350884", "464"}, {"B03", "Design Patterns", "Erich Gamma", "978-0201633610", "395"}, {"B04", "Head First Java", "Kathy Sierra", "978-1492037255", "720"}};
        for (String[] book : books) {
            String p = "item." + book[0] + ".";
            db.setProperty(p + "type", "book"); db.setProperty(p + "title", book[1]); db.setProperty(p + "creator", book[2]); db.setProperty(p + "isbn", book[3]); db.setProperty(p + "pageCount", book[4]);
        }
        db.setProperty("catalog.initialized", "true");
    }
    private void save() throws IOException {
        Files.createDirectories(file.getParent()); Path temporary = Files.createTempFile(file.getParent(), "library-", ".tmp");
        try {
            try (var out = new FileOutputStream(temporary.toFile())) { db.store(out, "Library persistent state"); out.getFD().sync(); }
            try { Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING); }
            catch (AtomicMoveNotSupportedException exception) { Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING); }
        } finally { Files.deleteIfExists(temporary); }
    }
    private void sendToken(String email, String purpose) throws Exception {
        String value = token();
        db.entrySet().removeIf(entry -> entry.getKey().toString().startsWith("token.") && (Long.parseLong(entry.getValue().toString().split("\\|", 3)[1]) < now() || entry.getValue().toString().startsWith(purpose + "|") && entry.getValue().toString().endsWith("|" + email)));
        db.setProperty("token." + digest(value), purpose + "|" + (now() + 1800) + "|" + email);
        String url = System.getenv().getOrDefault("APP_ORIGIN", "http://localhost:3000") + "/#" + purpose + "=" + value;
        AccountMail.send(file.getParent(), email, purpose.equals("verify") ? "Verify your library email" : "Reset your library password",
            "Open this link to " + (purpose.equals("verify") ? "verify your email" : "reset your password") + ":\n" + url + "\n\nThis one-time link expires in 30 minutes. If you did not request this email, ignore it.");
    }
    private String memberId(String email) { return db.getProperty("profile." + email + ".memberId"); }
    private static String deliveryHint() {
        String host = System.getenv("SMTP_HOST");
        return host == null || host.isBlank()
            ? "Local development: open the newest message for your email in data/outbox. No email is sent to Gmail without SMTP configuration."
            : "Check your email inbox and spam folder for the link.";
    }
    private void signIn(HttpExchange ex, String email) throws IOException {
        sessions.entrySet().removeIf(entry -> entry.getValue().expires() < now());
        String token = token();
        sessions.put(token, new Session(email, now() + 28800));
        setCookie(ex, token, 28800);
        reply(ex, 200, userJson(email), true);
    }
    private boolean isAdmin(String email) { return email.equalsIgnoreCase(System.getenv("LIBRARY_ADMIN_EMAIL")); }
    private void admin(String email) { require(isAdmin(email), 403, "Administrator access required."); }
    private Session session(HttpExchange ex) {
        String token = cookie(ex); Session user = sessions.get(token);
        if (user == null || user.expires() < now()) { sessions.remove(token); throw new Problem(401, "Please sign in."); } return user;
    }
    private void rate(String key, int limit) {
        checkRate(key, limit); Bucket bucket = attempts.get(key);
        attempts.put(key, new Bucket(bucket == null ? 1 : bucket.count() + 1, bucket == null ? now() + 900 : bucket.until()));
    }
    private void checkRate(String key, int limit) {
        attempts.entrySet().removeIf(entry -> entry.getValue().until() < now());
        Bucket bucket = attempts.get(key);
        require(bucket == null || bucket.count() < limit, 429, "Too many attempts. Please try again in 15 minutes.");
    }
    private String userJson(String email) { return "{\"email\":" + json(email) + ",\"role\":" + json(isAdmin(email) ? "admin" : "member") + ",\"memberId\":" + json(memberId(email)) + "}"; }
    private String libraryJson(String email) {
        List<String> items = new ArrayList<>(), members = new ArrayList<>();
        for (String key : new TreeSet<>(db.stringPropertyNames())) {
            if (key.startsWith("item.") && key.endsWith(".type")) {
                String id = key.substring(5, key.length() - 5), p = "item." + id + ".";
                StringBuilder item = new StringBuilder("{\"itemId\":" + json(id));
                for (String field : List.of("type", "title", "creator", "isbn", "pageCount", "issueNumber", "publicationDate")) item.append(",").append(json(field)).append(":").append(json(db.getProperty(p + field, "")));
                item.append(",\"isBorrowed\":").append(db.containsKey("loan." + id)).append("}"); items.add(item.toString());
            }
            if (key.startsWith("member.") && key.endsWith(".name")) {
                String id = key.substring(7, key.length() - 5);
                if (!isAdmin(email) && !id.equals(memberId(email))) continue;
                List<String> loans = new ArrayList<>();
                for (String loan : new TreeSet<>(db.stringPropertyNames())) if (loan.startsWith("loan.") && db.getProperty(loan).equals(id)) loans.add(json(loan.substring(5)));
                members.add("{\"memberId\":" + json(id) + ",\"name\":" + json(db.getProperty(key)) + ",\"type\":" + json(db.getProperty("member." + id + ".type")) + ",\"requestedType\":" + json(db.getProperty("member." + id + ".requestedType", "")) + ",\"borrowedItems\":[" + String.join(",", loans) + "]}");
            }
        }
        return "{\"user\":" + userJson(email) + ",\"items\":[" + String.join(",", items) + "],\"members\":[" + String.join(",", members) + "]}";
    }
    private static String json(String value) {
        if (value == null) return "null";
        StringBuilder out = new StringBuilder("\"");
        for (char c : value.toCharArray()) {
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else if (c < 32) out.append(String.format("\\u%04x", (int)c)); else out.append(c);
        }
        return out.append('"').toString();
    }
    private static Map<String, String> fields(HttpExchange ex) throws IOException {
        byte[] body = ex.getRequestBody().readNBytes(65537); require(body.length <= 65536, 413, "Request too large.");
        Map<String, String> fields = new HashMap<>();
        for (String pair : new String(body, StandardCharsets.UTF_8).split("&")) { String[] parts = pair.split("=", 2); if (parts.length == 2) fields.put(URLDecoder.decode(parts[0], StandardCharsets.UTF_8), URLDecoder.decode(parts[1], StandardCharsets.UTF_8)); } return fields;
    }
    private static String text(Map<String, String> fields, String key, int length) {
        String value = fields.getOrDefault(key, "").trim(); require(!value.isEmpty() && value.length() <= length && value.chars().noneMatch(Character::isISOControl), 400, "Enter a valid " + key + "."); return value;
    }
    private static String identifier(Map<String, String> fields, String key) {
        String value = text(fields, key, 64); require(value.matches("[A-Za-z0-9_-]+"), 400, "IDs may contain letters, numbers, underscores and hyphens."); return value;
    }
    private static String positive(Map<String, String> fields, String key) {
        String value = text(fields, key, 8); require(value.matches("[0-9]+") && Integer.parseInt(value) > 0, 400, key + " must be a positive whole number."); return value;
    }
    private static String password(Map<String, String> fields) {
        String value = fields.getOrDefault("password", ""); require(value.length() >= 8 && value.length() <= 128, 400, "Password must contain 8–128 characters."); return value;
    }
    private String passwordHash(String password) throws GeneralSecurityException {
        byte[] salt = new byte[16]; random.nextBytes(salt); return Base64.getEncoder().encodeToString(salt) + ":" + hash(password, salt);
    }
    private static String hash(String password, byte[] salt) throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, 210000, 256);
        try { return Base64.getEncoder().encodeToString(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded()); } finally { spec.clearPassword(); }
    }
    private static String digest(String value) throws GeneralSecurityException { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
    private String token() { byte[] bytes = new byte[32]; random.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    private static long now() { return Instant.now().getEpochSecond(); }
    private static void require(boolean condition, int status, String message) { if (!condition) throw new Problem(status, message); }
    private static String cookie(HttpExchange ex) {
        String cookies = ex.getRequestHeaders().getFirst("Cookie");
        if (cookies != null) for (String cookie : cookies.split(";")) { String[] pair = cookie.trim().split("=", 2); if (pair.length == 2 && pair[0].equals("library_session")) return pair[1]; } return "";
    }
    private static void setCookie(HttpExchange ex, String token, int age) {
        boolean secure = System.getenv().getOrDefault("APP_ORIGIN", "").startsWith("https://");
        ex.getResponseHeaders().add("Set-Cookie", "library_session=" + token + "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=" + age + (secure ? "; Secure" : ""));
    }
    private static void reply(HttpExchange ex, int status, String text, boolean json) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8); ex.getResponseHeaders().set("Content-Type", (json ? "application/json" : "text/plain") + "; charset=utf-8");
        ex.getResponseHeaders().set("Cache-Control", "no-store"); ex.sendResponseHeaders(status, bytes.length); ex.getResponseBody().write(bytes);
    }
}
