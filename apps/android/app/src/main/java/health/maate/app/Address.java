package health.maate.app;

import java.net.URI;
import java.util.Locale;

/** The address of one Maate: always https, always only the host */
final class Address {
    private Address() {}

    /** "maate.example.com/login" becomes "https://maate.example.com". Null when it is no such address. */
    static String clean(String typed) {
        if (typed == null) return null;
        String s = typed.trim();
        if (!s.contains("://")) s = "https://" + s;
        try {
            URI u = new URI(s);
            String host = u.getHost();
            boolean good = "https".equalsIgnoreCase(u.getScheme())
                    && host != null && host.contains(".") && u.getUserInfo() == null;
            if (!good) return null;
            String port = u.getPort() == -1 ? "" : ":" + u.getPort();
            return "https://" + host.toLowerCase(Locale.ROOT) + port;
        } catch (Exception e) {
            return null;
        }
    }
}
