package com.voicesaathi;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;

/**
 * VoiceSaathi v3 backend — plain Java 17 HTTP server, zero dependencies,
 * zero API keys. The main screen and every demo flow work without secrets.
 *
 * APIs:
 *   GET  /api/health
 *   POST /api/commands/parse   {"text":"Mummy ko bolo kal bazaar jaunga"}
 *   GET  /api/prices?items=doodh,bread
 *   GET  /api/research?q=...
 *   GET  /api/update
 *   GET  /api/history
 *   POST /api/history          {"action":"...","status":"done"}
 */
public class VoiceSaathiApplication {

    private final List<Map<String, String>> history = new CopyOnWriteArrayList<>();

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        VoiceSaathiApplication app = new VoiceSaathiApplication();
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api/health", ex -> app.json(ex, 200,
                "{\"status\":\"ok\",\"app\":\"VoiceSaathi\",\"version\":\"3.0\"}"));
        server.createContext("/api/commands/parse", app::parseCommand);
        server.createContext("/api/prices", app::prices);
        server.createContext("/api/research", app::research);
        server.createContext("/api/update", app::dailyUpdate);
        server.createContext("/api/history", app::history);
        server.createContext("/api/trip", app::trip);
        server.createContext("/api/bills", app::bills);
        server.createContext("/api/phonecheck", app::phoneCheck);
        server.createContext("/api/family", app::family);
        server.createContext("/api/callsearch", app::callSearch);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
        System.out.println("VoiceSaathi backend listening on port " + port);
    }

    // ---------------------------------------------------------------- parse

    private void parseCommand(HttpExchange ex) throws IOException {
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) { json(ex, 405, err("POST only")); return; }
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        String text = jsonField(body, "text").trim();
        if (text.isEmpty()) { json(ex, 400, err("text is required")); return; }
        json(ex, 200, parse(text));
    }

    /** Rule-based Hinglish + Devanagari intent parser. Deterministic, offline. */
    static String parse(String raw) {
        String text = raw.trim();
        String lower = " " + text.toLowerCase() + " ";

        if (has(lower, text, new String[]{"mummy ke phone", "mummy ke mobile", "aadhaar ki photo", "aadhar ki photo"},
                new String[]{"मम्मी के फोन", "आधार की फोटो"})) {
            return obj("intent", "family",
                    "spoken", "Mummy ke phone par permission mang raha hun. Bina Mummy ke Haan ke kuch nahi hoga.");
        }
        if (has(lower, text, new String[]{"flight", "hotel", "trip plan", "yatra plan", "delhi jana", "ghumne jana"},
                new String[]{"फ्लाइट", "होटल"})) {
            return obj("intent", "trip", "from", "Mumbai", "to", "Delhi",
                    "spoken", "Mumbai se Delhi ka poora plan bana raha hun. Flight, hotel aur cab teeno compare karke teen plan bataunga.");
        }
        if (has(lower, text, new String[]{"bill"}, new String[]{"बिल"})) {
            return obj("intent", "bills",
                    "spoken", "Aapke saare bill dhundh raha hun. Rakam aur last date bolkar bataunga.");
        }
        if (has(lower, text, new String[]{"mobile me problem", "phone me problem", "theek karo", "thik karo", "error aa raha", "phone kharab"},
                new String[]{"मोबाइल में प्रॉब्लम", "ठीक करो"})) {
            return obj("intent", "phonefix",
                    "spoken", "Phone check kar raha hun. Problem dhundh kar easy bhasha me bataunga.");
        }
        if (has(lower, text, new String[]{"phone lagao", "call karo", "call lagao", "customer care", "bijli office", "dukaan wale ko"},
                new String[]{"फोन लगाओ", "कॉल करो"})) {
            String who = "Bijli office";
            if (lower.contains("customer care") && lower.contains("bank")) who = "Bank customer care";
            else if (lower.contains("customer care")) who = "Customer care";
            else if (lower.contains("dukaan") || lower.contains("dukan")) who = "Dukaan wala";
            return obj("intent", "callsearch", "query", who,
                    "spoken", who + " ka number saved nahi hai. Internet se dhundh raha hun, confirm karke hi call lagaunga.");
        }
        if (has(lower, text, new String[]{"aaj ka update", "update batao", "aaj ki khabar", "news batao", "briefing"},
                new String[]{"आज का अपडेट", "अपडेट बताओ", "आज की खबर"})) {
            return obj("intent", "update", "spoken", "Aaj ka update suna raha hun.");
        }
        if (has(lower, text, new String[]{"history", "pichla kaam", "kya kya kiya"},
                new String[]{"हिस्ट्री", "पिछला काम"})) {
            return obj("intent", "history", "spoken", "Aapke pichle kaam dikha raha hun.");
        }
        if (has(lower, text, new String[]{"youtube", "you tube", "gaana lagao", "gana lagao", "song lagao", "video lagao", "dilbar"},
                new String[]{"यूट्यूब", "गाना लगाओ", "दिलबर"})) {
            String query = extractQuery(text, lower,
                    new String[]{"youtube par", "youtube pe", "youtube", "you tube", "par lagao", "lagao", "bajao", "chalao", "gaana", "gana", "song", "video"},
                    new String[]{"यूट्यूब पर", "यूट्यूब", "लगाओ", "बजाओ", "चलाओ", "गाना"});
            if (query.isEmpty()) query = "Dilbar Dilbar";
            return obj("intent", "youtube", "query", query,
                    "spoken", "YouTube par " + query + " ke results mil gaye. Kaunsa wala chalau, number boliye ya tap kijiye.");
        }
        boolean groceryWord = has(lower, text,
                new String[]{"mangwa", "mangao", "order karo", "blinkit", "zepto", "instamart", "bigbasket", "grocery", "samaan", "saman"},
                new String[]{"मंगवा", "मंगाओ", "ऑर्डर", "ब्लिंकिट", "सामान"});
        List<String> items = extractItems(lower, text);
        if (groceryWord || !items.isEmpty()) {
            if (items.isEmpty()) items = List.of("doodh", "bread");
            StringBuilder arr = new StringBuilder("[");
            for (int i = 0; i < items.size(); i++) {
                if (i > 0) arr.append(',');
                arr.append('"').append(esc(items.get(i))).append('"');
            }
            arr.append(']');
            return "{\"intent\":\"grocery\",\"items\":" + arr
                    + ",\"spoken\":\"" + esc(String.join(", ", items)
                    + " ke liye sab apps ke daam compare kar raha hun. Sabse sasta total wala bataunga.") + "\"}";
        }
        String contact = extractContact(lower, text);
        boolean messageWord = has(lower, text,
                new String[]{"ko bolo", "ko bol do", "ko message", "whatsapp", "message bhejo", "msg karo", "ko bata do", "ko keh do"},
                new String[]{"को बोलो", "को बोल दो", "व्हाट्सएप", "मैसेज", "को बता दो"});
        if (contact != null || messageWord) {
            String who = contact == null ? "Mummy" : contact;
            String message = extractMessage(text, lower, who);
            if (message.isEmpty()) message = "Main thodi der me aa raha hun.";
            return obj("intent", "message", "contact", who, "message", message,
                    "spoken", who + " ko ye message bheju? " + message + " Haan ya nahi boliye.");
        }
        if (has(lower, text, new String[]{"kya hai", "kyun", "kaise", "kab hai", "kitna", "batao", "search karo", "google karo", "?"},
                new String[]{"क्या है", "क्यों", "कैसे", "बताओ"})) {
            return obj("intent", "research", "query", text,
                    "spoken", "Jankari dhundh raha hun, source ke saath bataunga.");
        }
        return obj("intent", "unknown",
                "spoken", "Samajh nahi aaya. Aap bol sakte hain: Mummy ko bolo, ya doodh bread mangwa do, ya YouTube par gaana lagao, ya aaj ka update batao.");
    }

    private static boolean has(String lower, String text, String[] latin, String[] devanagari) {
        for (String w : latin) if (lower.contains(w)) return true;
        for (String w : devanagari) if (text.contains(w)) return true;
        return false;
    }

    private static final Map<String, String> CONTACTS = new LinkedHashMap<>();
    static {
        CONTACTS.put("mummy", "Mummy"); CONTACTS.put("mummy ji", "Mummy"); CONTACTS.put("maa", "Mummy");
        CONTACTS.put("papa", "Papa"); CONTACTS.put("sister", "Sister"); CONTACTS.put("behen", "Sister");
        CONTACTS.put("bhai", "Bhai"); CONTACTS.put("dost", "Dost");
        CONTACTS.put("मम्मी", "Mummy"); CONTACTS.put("माँ", "Mummy"); CONTACTS.put("मां", "Mummy");
        CONTACTS.put("पापा", "Papa"); CONTACTS.put("बहन", "Sister"); CONTACTS.put("भाई", "Bhai");
    }

    private static String extractContact(String lower, String text) {
        for (Map.Entry<String, String> e : CONTACTS.entrySet()) {
            if (lower.contains(" " + e.getKey() + " ") || lower.contains(" " + e.getKey() + " ko")
                    || text.contains(e.getKey())) return e.getValue();
        }
        return null;
    }

    private static String extractMessage(String text, String lower, String contact) {
        String[] markers = {"ko bolo", "ko bol do", "ko bata do", "ko keh do", "message bhejo", "bol do", "bolo",
                "को बोलो", "को बोल दो", "को बता दो", "बोलो"};
        for (String m : markers) {
            int i = lower.indexOf(m);
            if (i >= 0) {
                String rest = text.substring(Math.min(text.length(), i + m.length()))
                        .replaceAll("^[\\s,:\\-]+", "").trim();
                if (!rest.isEmpty()) return capitalize(rest);
            }
        }
        String cleaned = text.replaceAll("(?i)whatsapp par|whatsapp pe|whatsapp", "").trim();
        for (String name : CONTACTS.keySet()) cleaned = cleaned.replaceAll("(?i)\\b" + name + "\\b", "").trim();
        cleaned = cleaned.replaceAll("^[\\s,:\\-]+|[\\s,:\\-]+$", "").trim();
        return cleaned.isEmpty() ? "" : capitalize(cleaned);
    }

    /** Known grocery vocabulary (Hinglish + Devanagari) -> canonical item name. */
    private static final Map<String, String> GROCERY = new LinkedHashMap<>();
    static {
        String[][] pairs = {
            {"doodh", "doodh"}, {"milk", "doodh"}, {"दूध", "doodh"},
            {"bread", "bread"}, {"ब्रेड", "bread"},
            {"anda", "anda"}, {"ande", "anda"}, {"egg", "anda"}, {"अंडा", "anda"},
            {"aalu", "aalu"}, {"aloo", "aalu"}, {"potato", "aalu"}, {"आलू", "aalu"},
            {"tamatar", "tamatar"}, {"tomato", "tamatar"}, {"टमाटर", "tamatar"},
            {"pyaaz", "pyaaz"}, {"pyaz", "pyaaz"}, {"onion", "pyaaz"}, {"प्याज", "pyaaz"},
            {"atta", "atta"}, {"आटा", "atta"}, {"chawal", "chawal"}, {"rice", "chawal"}, {"चावल", "chawal"},
            {"chini", "chini"}, {"sugar", "chini"}, {"चीनी", "chini"},
            {"chai", "chai patti"}, {"tea", "chai patti"}, {"चाय", "chai patti"},
            {"namak", "namak"}, {"salt", "namak"}, {"नमक", "namak"},
            {"tel", "tel"}, {"oil", "tel"}, {"तेल", "tel"},
            {"sabzi", "sabzi"}, {"सब्जी", "sabzi"}, {"kela", "kela"}, {"banana", "kela"}, {"केला", "kela"},
            {"seb", "seb"}, {"apple", "seb"}, {"सेब", "seb"},
            {"dahi", "dahi"}, {"curd", "dahi"}, {"दही", "dahi"},
            {"paneer", "paneer"}, {"पनीर", "paneer"},
            {"biscuit", "biscuit"}, {"बिस्कुट", "biscuit"},
            {"ice cream", "ice cream"}, {"icecream", "ice cream"}, {"आइसक्रीम", "ice cream"},
            {"cadbury", "chocolate"}, {"chocolate", "chocolate"}, {"चॉकलेट", "chocolate"},
            {"maggi", "maggi"}, {"मैगी", "maggi"},
            {"dal", "dal"}, {"दाल", "dal"}, {"haldi", "haldi"}, {"हल्दी", "haldi"},
        };
        for (String[] p : pairs) GROCERY.put(p[0], p[1]);
    }

    private static List<String> extractItems(String lower, String text) {
        List<String> found = new ArrayList<>();
        for (Map.Entry<String, String> e : GROCERY.entrySet()) {
            boolean hit = e.getKey().matches("[a-z ]+")
                    ? lower.contains(" " + e.getKey() + " ") || lower.contains(" " + e.getKey() + ",")
                    : text.contains(e.getKey());
            if (hit && !found.contains(e.getValue())) found.add(e.getValue());
        }
        return found;
    }

    private static String extractQuery(String text, String lower, String[] latinStrip, String[] devStrip) {
        String q = text;
        for (String w : devStrip) q = q.replace(w, " ");
        String lq = " " + q.toLowerCase() + " ";
        for (String w : latinStrip) lq = lq.replace(" " + w + " ", " ");
        q = lq.replaceAll("\\s+", " ").trim();
        return q.isEmpty() ? "" : capitalize(q);
    }

    // --------------------------------------------------------------- prices

    private record Platform(String name, double factor, int delivery, int freeAbove,
                            String time, double rating) {}

    private static final List<Platform> PLATFORMS = List.of(
            new Platform("Blinkit", 1.00, 25, 199, "10 min", 4.5),
            new Platform("Zepto", 0.96, 19, 149, "12 min", 4.4),
            new Platform("Swiggy Instamart", 1.04, 30, 249, "15 min", 4.3),
            new Platform("BigBasket", 0.92, 40, 500, "2 ghante", 4.6),
            new Platform("Amazon", 0.98, 0, 0, "Kal tak", 4.7),
            new Platform("Flipkart", 0.94, 35, 499, "Kal tak", 4.2));

    /** item -> [base price Rs, pack size, MRP Rs] — sample demo catalogue. */
    private static final Map<String, Object[]> CATALOG = new LinkedHashMap<>();
    static {
        CATALOG.put("doodh", new Object[]{28, "500 ml", 30});
        CATALOG.put("bread", new Object[]{25, "400 g", 30});
        CATALOG.put("anda", new Object[]{84, "12 piece", 96});
        CATALOG.put("aalu", new Object[]{32, "1 kg", 40});
        CATALOG.put("tamatar", new Object[]{36, "500 g", 45});
        CATALOG.put("pyaaz", new Object[]{42, "1 kg", 55});
        CATALOG.put("atta", new Object[]{245, "5 kg", 290});
        CATALOG.put("chawal", new Object[]{310, "5 kg", 360});
        CATALOG.put("chini", new Object[]{45, "1 kg", 52});
        CATALOG.put("chai patti", new Object[]{135, "250 g", 160});
        CATALOG.put("namak", new Object[]{28, "1 kg", 30});
        CATALOG.put("tel", new Object[]{145, "1 litre", 175});
        CATALOG.put("sabzi", new Object[]{60, "1 kg mix", 75});
        CATALOG.put("kela", new Object[]{48, "1 dozen", 60});
        CATALOG.put("seb", new Object[]{160, "1 kg", 200});
        CATALOG.put("dahi", new Object[]{35, "400 g", 40});
        CATALOG.put("paneer", new Object[]{95, "200 g", 110});
        CATALOG.put("biscuit", new Object[]{30, "200 g", 35});
        CATALOG.put("ice cream", new Object[]{120, "700 ml", 150});
        CATALOG.put("chocolate", new Object[]{80, "90 g", 90});
        CATALOG.put("maggi", new Object[]{56, "4 pack", 60});
        CATALOG.put("dal", new Object[]{140, "1 kg", 165});
        CATALOG.put("haldi", new Object[]{42, "200 g", 50});
    }

    private void prices(HttpExchange ex) throws IOException {
        Map<String, String> q = queryParams(ex);
        String itemsParam = q.getOrDefault("items", "doodh,bread");
        List<String> items = new ArrayList<>();
        for (String s : itemsParam.split(",")) {
            String t = s.trim().toLowerCase();
            if (!t.isEmpty()) items.add(t);
        }
        if (items.isEmpty()) items = List.of("doodh", "bread");

        StringBuilder sb = new StringBuilder("{\"sampleData\":true,\"items\":[");
        for (int i = 0; i < items.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append('"').append(esc(items.get(i))).append('"');
        }
        sb.append("],\"platforms\":[");

        String bestPlatform = null;
        int bestTotal = Integer.MAX_VALUE;
        List<String> platformJson = new ArrayList<>();
        for (Platform p : PLATFORMS) {
            int subtotal = 0, mrpTotal = 0;
            StringBuilder lines = new StringBuilder();
            for (String item : items) {
                Object[] c = CATALOG.getOrDefault(item, genericItem(item));
                int price = Math.max(5, (int) Math.round((int) c[0] * p.factor()));
                int mrp = (int) c[2];
                subtotal += price; mrpTotal += mrp;
                if (lines.length() > 0) lines.append(',');
                lines.append("{\"item\":\"").append(esc(item)).append("\",\"pack\":\"")
                        .append(esc((String) c[1])).append("\",\"price\":").append(price)
                        .append(",\"mrp\":").append(mrp).append('}');
            }
            int delivery = (p.freeAbove() == 0 || subtotal >= p.freeAbove()) ? 0 : p.delivery();
            int total = subtotal + delivery;
            if (total < bestTotal) { bestTotal = total; bestPlatform = p.name(); }
            platformJson.add("{\"platform\":\"" + esc(p.name()) + "\",\"lines\":[" + lines
                    + "],\"subtotal\":" + subtotal + ",\"discount\":" + Math.max(0, mrpTotal - subtotal)
                    + ",\"deliveryCharge\":" + delivery + ",\"total\":" + total
                    + ",\"deliveryTime\":\"" + esc(p.time()) + "\",\"sellerRating\":" + p.rating() + "}");
        }
        sb.append(String.join(",", platformJson));
        sb.append("],\"bestPlatform\":\"").append(esc(bestPlatform))
                .append("\",\"bestTotal\":").append(bestTotal)
                .append(",\"spoken\":\"").append(esc("Sabse sasta total " + bestPlatform
                        + " par hai, kul " + bestTotal + " rupaye. Wahi order karu, ya dusra app boliye."))
                .append("\"}");
        json(ex, 200, sb.toString());
    }

    /** Deterministic price for any item outside the catalogue, so nothing is a dead end. */
    private static Object[] genericItem(String item) {
        int base = 30 + Math.abs(item.hashCode() % 120);
        return new Object[]{base, "1 pack", (int) Math.round(base * 1.2)};
    }

    // ------------------------------------------------------------- research

    private void research(HttpExchange ex) throws IOException {
        String q = queryParams(ex).getOrDefault("q", "").trim();
        String lower = q.toLowerCase();
        String answer;
        List<String[]> sources = new ArrayList<>();
        if (lower.contains("train") || lower.contains("rail")) {
            answer = "Train ki live jankari ke liye NTES app ya enquiry number 139 par call karna sabse sahi hai. "
                    + "Demo me ye sample jawab hai; asli app me live source se jawab aayega.";
            sources.add(new String[]{"Indian Railways NTES", "https://enquiry.indianrail.gov.in"});
            sources.add(new String[]{"RailMadad", "https://railmadad.indianrailways.gov.in"});
        } else if (lower.contains("mausam") || lower.contains("weather") || lower.contains("barish")) {
            answer = "Mausam ki sahi jankari IMD ki website par milti hai. Demo me ye sample jawab hai; "
                    + "asli app me aapke sheher ka live mausam bolkar sunaya jayega.";
            sources.add(new String[]{"IMD Mausam", "https://mausam.imd.gov.in"});
        } else if (lower.contains("exam") || lower.contains("result") || lower.contains("pariksha")) {
            answer = "Exam aur result ki official jankari board ya university ki website par aati hai. "
                    + "Demo me ye sample jawab hai; asli app me aapke exam ka update roz sunaya jayega.";
            sources.add(new String[]{"National Testing Agency", "https://nta.ac.in"});
        } else {
            answer = "Aapne poocha: " + (q.isEmpty() ? "kuch nahi" : q) + ". Demo me ye sample jawab hai, "
                    + "source neeche diye hain. Asli app me jawab live source se aayega aur source bolkar bhi sunaya jayega, "
                    + "taaki galat jankari par bharosa na karna pade.";
            sources.add(new String[]{"Wikipedia", "https://hi.wikipedia.org"});
            sources.add(new String[]{"Google Search", "https://www.google.com/search?q="
                    + java.net.URLEncoder.encode(q, StandardCharsets.UTF_8)});
        }
        StringBuilder sb = new StringBuilder("{\"sampleData\":true,\"query\":\"").append(esc(q))
                .append("\",\"answer\":\"").append(esc(answer)).append("\",\"sources\":[");
        for (int i = 0; i < sources.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append("{\"title\":\"").append(esc(sources.get(i)[0]))
                    .append("\",\"url\":\"").append(esc(sources.get(i)[1])).append("\"}");
        }
        sb.append("]}");
        json(ex, 200, sb.toString());
    }

    // --------------------------------------------------------------- update

    private void dailyUpdate(HttpExchange ex) throws IOException {
        String today = LocalDateTime.now().format(DateTimeFormatter.ofPattern("d MMMM yyyy"));
        String body = "{\"sampleData\":true,\"date\":\"" + esc(today) + "\",\"sections\":["
                + "{\"title\":\"Exam update\",\"text\":\"Aaj koi naya form nahi khula. Kal subah 10 baje admit card check karna hai.\"},"
                + "{\"title\":\"Kaam / business\",\"text\":\"Kal ke 2 order pending hain. Ek customer ka payment aana baki hai, shaam ko yaad dilana hai.\"},"
                + "{\"title\":\"Mausam\",\"text\":\"Aaj halki barish ho sakti hai. Bahar jao to chhata le jana.\"},"
                + "{\"title\":\"Yaad dilana\",\"text\":\"Raat ko dawai leni hai, khana khane ke baad.\"}"
                + "],\"spoken\":\"" + esc("Aaj ka update. Exam: kal subah 10 baje admit card check karna hai. "
                + "Kaam: 2 order pending hain, ek payment baki hai. Mausam: halki barish ho sakti hai, chhata le jana. "
                + "Aur raat ko khana khane ke baad dawai leni hai.") + "\"}";
        json(ex, 200, body);
    }


    // ------------------------------------------------------- v3 advanced

    private void trip(HttpExchange ex) throws IOException {
        Map<String, String> q = queryParams(ex);
        String from = q.getOrDefault("from", "Mumbai");
        String to = q.getOrDefault("to", "Delhi");
        String body = "{\"sampleData\":true,\"from\":\"" + esc(from) + "\",\"to\":\"" + esc(to) + "\",\"plans\":["
            + "{\"name\":\"Sabse sasta plan\",\"flight\":\"IndiGo subah 6:10, seedhi flight\",\"flightPrice\":4299,"
            + "\"hotel\":\"Hotel City Stay, station ke paas, 1 raat\",\"hotelPrice\":1499,"
            + "\"cab\":\"Airport se hotel cab\",\"cabPrice\":549,\"total\":6347,"
            + "\"note\":\"Subah jaldi uthna padega, paisa sabse kam lagega.\"},"
            + "{\"name\":\"Tez plan\",\"flight\":\"Air India dopahar 12:30, seedhi flight\",\"flightPrice\":5899,"
            + "\"hotel\":\"Hotel Metro Inn, metro ke paas, 1 raat\",\"hotelPrice\":2199,"
            + "\"cab\":\"Airport se hotel cab, turant milegi\",\"cabPrice\":649,\"total\":8747,"
            + "\"note\":\"Time bachega, hotel bhi acha hai.\"},"
            + "{\"name\":\"Aaram wala plan\",\"flight\":\"Vistara shaam 5:45, khana shaamil\",\"flightPrice\":7499,"
            + "\"hotel\":\"Hotel Grand Plaza, 4 star, nashta shaamil\",\"hotelPrice\":3999,"
            + "\"cab\":\"Badi cab, driver airport par khada milega\",\"cabPrice\":899,\"total\":12397,"
            + "\"note\":\"Sabse aaram, paisa zyada lagega.\"}],"
            + "\"spoken\":\"" + esc("Teen plan ready hain. Ek wala sabse sasta, kul 6347 rupaye. Do wala tez, 8747 rupaye. "
            + "Teen wala aaram wala, 12397 rupaye. Kaunsa plan chahiye, number boliye ya tap kijiye.") + "\"}";
        json(ex, 200, body);
    }

    private void bills(HttpExchange ex) throws IOException {
        String body = "{\"sampleData\":true,\"total\":2685,\"bills\":["
            + "{\"name\":\"Light bill (bijli)\",\"amount\":1240,\"due\":\"15 December\",\"warn\":true,"
            + "\"note\":\"Ye bill pichle mahine se 400 rupaye zyada hai. AC ya heater zyada chala hoga, check kar lena.\"},"
            + "{\"name\":\"Water bill (paani)\",\"amount\":385,\"due\":\"18 December\",\"warn\":false,\"note\":\"\"},"
            + "{\"name\":\"Gas bill\",\"amount\":1060,\"due\":\"20 December\",\"warn\":false,\"note\":\"\"}],"
            + "\"spoken\":\"" + esc("Teen bill aaye hain. Light bill 1240 rupaye, last date 15 December. "
            + "Dhyaan dijiye, ye pichle mahine se 400 rupaye zyada hai. Water bill 385 rupaye, 18 December. "
            + "Gas bill 1060 rupaye, 20 December. Kul 2685 rupaye. Sab pay kar dun?") + "\"}";
        json(ex, 200, body);
    }

    private void phoneCheck(HttpExchange ex) throws IOException {
        String body = "{\"sampleData\":true,\"checks\":["
            + "{\"name\":\"Storage (jagah)\",\"status\":\"problem\",\"detail\":\"Phone ki jagah 96% bhar gayi hai. Isi liye app ruk ruk kar chal raha hai.\"},"
            + "{\"name\":\"App crash\",\"status\":\"problem\",\"detail\":\"WhatsApp 3 baar band hua. Uska purana cache saaf karne se theek hoga.\"},"
            + "{\"name\":\"Internet\",\"status\":\"ok\",\"detail\":\"Internet theek chal raha hai.\"},"
            + "{\"name\":\"Battery\",\"status\":\"ok\",\"detail\":\"Battery theek hai, koi app zyada battery nahi kha raha.\"},"
            + "{\"name\":\"Update\",\"status\":\"problem\",\"detail\":\"Ek system update baki hai. Raat ko Wi-Fi par kar lena.\"}],"
            + "\"spoken\":\"" + esc("Check ho gaya. Do problem mili. Ek, phone ki jagah 96 percent bhar gayi hai. "
            + "Do, WhatsApp ka purana cache saaf karna hai. Internet aur battery theek hain. "
            + "Main safe wala fix kar dun? Kuch delete nahi hoga.") + "\"}";
        json(ex, 200, body);
    }

    private void family(HttpExchange ex) throws IOException {
        json(ex, 200, "{\"sampleData\":true,\"request\":\"Aadhaar ki photo\",\"from\":\"Beta\","
            + "\"spoken\":\"" + esc("Mummy ji, aapke bete ne Aadhaar ki photo mangi hai. Bhejun? Haan ya nahi boliye.") + "\"}");
    }

    private void callSearch(HttpExchange ex) throws IOException {
        String q = queryParams(ex).getOrDefault("q", "Bijli office").trim();
        String lower = q.toLowerCase();
        String name, number, label, note;
        if (lower.contains("bank")) {
            name = "Bank customer care"; number = "1800 111 2211";
            label = "Bank customer care (demo number)";
            note = "Bank kabhi OTP ya PIN nahi mangta. Koi mange to phone kaat dijiye.";
        } else if (lower.contains("customer")) {
            name = "Customer care"; number = "1800 123 4567";
            label = "Customer care (demo number)"; note = "";
        } else if (lower.contains("dukaan") || lower.contains("dukan") || lower.contains("store")) {
            name = "Dukaan wala"; number = "98765 43210";
            label = "Sharma General Store (demo number)"; note = "";
        } else {
            name = "Bijli office"; number = "1912";
            label = "Bijli shikayat number (demo)";
            note = "Ye sarkari bijli helpline jaisa number hai.";
        }
        json(ex, 200, "{\"sampleData\":true,\"name\":\"" + esc(name) + "\",\"number\":\"" + esc(number)
            + "\",\"label\":\"" + esc(label) + "\",\"note\":\"" + esc(note) + "\"}");
    }

    // -------------------------------------------------------------- history

    private void history(HttpExchange ex) throws IOException {
        if ("POST".equalsIgnoreCase(ex.getRequestMethod())) {
            String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            Map<String, String> entry = new LinkedHashMap<>();
            entry.put("action", jsonField(body, "action"));
            entry.put("status", jsonField(body, "status").isEmpty() ? "done" : jsonField(body, "status"));
            entry.put("time", LocalDateTime.now().format(DateTimeFormatter.ofPattern("d MMM, h:mm a")));
            history.add(0, entry);
            json(ex, 201, "{\"saved\":true}");
            return;
        }
        StringBuilder sb = new StringBuilder("{\"history\":[");
        for (int i = 0; i < history.size(); i++) {
            if (i > 0) sb.append(',');
            Map<String, String> e = history.get(i);
            sb.append("{\"action\":\"").append(esc(e.get("action")))
                    .append("\",\"status\":\"").append(esc(e.get("status")))
                    .append("\",\"time\":\"").append(esc(e.get("time"))).append("\"}");
        }
        sb.append("]}");
        json(ex, 200, sb.toString());
    }

    // -------------------------------------------------------------- helpers

    private static Map<String, String> queryParams(HttpExchange ex) {
        Map<String, String> map = new LinkedHashMap<>();
        String raw = ex.getRequestURI().getRawQuery();
        if (raw == null) return map;
        for (String pair : raw.split("&")) {
            int i = pair.indexOf('=');
            if (i > 0) map.put(URLDecoder.decode(pair.substring(0, i), StandardCharsets.UTF_8),
                    URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8));
        }
        return map;
    }

    /** Minimal JSON string-field reader (handles \" and \\ escapes). */
    static String jsonField(String json, String field) {
        if (json == null) return "";
        String needle = "\"" + field + "\"";
        int i = json.indexOf(needle);
        if (i < 0) return "";
        int colon = json.indexOf(':', i + needle.length());
        if (colon < 0) return "";
        int start = json.indexOf('"', colon);
        if (start < 0) return "";
        StringBuilder sb = new StringBuilder();
        for (int j = start + 1; j < json.length(); j++) {
            char c = json.charAt(j);
            if (c == '\\' && j + 1 < json.length()) {
                char n = json.charAt(++j);
                sb.append(switch (n) {
                    case 'n' -> '\n'; case 't' -> '\t'; case 'r' -> '\r';
                    default -> n;
                });
            } else if (c == '"') {
                break;
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String obj(String... kv) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < kv.length; i += 2) {
            if (i > 0) sb.append(',');
            sb.append('"').append(kv[i]).append("\":\"").append(esc(kv[i + 1])).append('"');
        }
        return sb.append('}').toString();
    }

    private static String err(String msg) { return "{\"error\":\"" + esc(msg) + "\"}"; }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t");
    }

    private static String capitalize(String s) {
        if (s.isEmpty()) return s;
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private void json(HttpExchange ex, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        ex.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
        ex.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            ex.sendResponseHeaders(204, -1);
            ex.close();
            return;
        }
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(bytes); }
    }
}
