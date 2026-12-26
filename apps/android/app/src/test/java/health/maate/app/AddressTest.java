package health.maate.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class AddressTest {
    @Test
    public void keepsOnlyTheHost() {
        assertEquals("https://maate.example.com", Address.clean(" Maate.example.com/get-app?x=1 "));
        assertEquals("https://a-b.trycloudflare.com", Address.clean("https://a-b.trycloudflare.com/"));
        assertEquals("https://maate.example.com:8443", Address.clean("maate.example.com:8443"));
    }

    @Test
    public void refusesWhatIsNotASafeAddress() {
        for (String bad : new String[] {null, "", "maate", "http://maate.example.com", "javascript://a.b/%0aalert(1)",
                "https://maate.example.com@evil.example", "file:///etc/hosts"})
            assertNull(bad, Address.clean(bad));
    }
}
