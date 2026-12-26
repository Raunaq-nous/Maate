package health.maate.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;

/**
 * Asks once which Maate this phone belongs to.
 * A link can only fill the address in. The person sees it and says yes, because a password is typed there next.
 */
public class AddressActivity extends Activity {
    private EditText field;
    private TextView note;
    private Button go;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.address);
        field = findViewById(R.id.field);
        note = findViewById(R.id.note);
        go = findViewById(R.id.go);
        go.setOnClickListener(v -> connect());
        field.setOnEditorActionListener((v, id, e) -> {
            connect();
            return true;
        });
        fill(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        fill(intent);
    }

    private void fill(Intent intent) {
        Uri link = intent.getData();
        String offered = link == null ? null : Address.clean(link.getQueryParameter("at"));
        String now = offered != null ? offered : MaateActivity.address(this);
        if (now != null) field.setText(now.substring("https://".length()));
        note.setText(offered != null ? R.string.check : R.string.how);
    }

    private void connect() {
        String address = Address.clean(field.getText().toString());
        if (address == null) {
            note.setText(R.string.not_an_address);
            return;
        }
        go.setEnabled(false);
        note.setText(R.string.looking);
        new Thread(() -> {
            boolean found = isMaate(address);
            runOnUiThread(() -> {
                if (isFinishing()) return;
                go.setEnabled(true);
                if (!found) {
                    note.setText(R.string.not_found);
                    return;
                }
                MaateActivity.keep(this, address);
                startActivity(new Intent(this, MaateActivity.class)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
                finish();
            });
        }).start();
    }

    private static boolean isMaate(String address) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(address + "/manifest.json").openConnection();
            c.setConnectTimeout(10_000);
            c.setReadTimeout(10_000);
            try (InputStream in = c.getInputStream(); Scanner s = new Scanner(in, "UTF-8")) {
                return s.useDelimiter("\\A").hasNext() && s.next().contains("Maate");
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            return false;
        }
    }
}
