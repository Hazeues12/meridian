// After `npx cap add android`: full screen, screen stays on, one steady signing key so updates install over the old copy, and a rising version number.
import fs from 'node:fs'; const v = Number(process.argv[2]) || 1, A = 'android/app/', id = 'io/github/hazeues12/meridian';
fs.writeFileSync(`${A}src/main/java/${id}/MainActivity.java`, `package io.github.hazeues12.meridian;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) { super.onCreate(state); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); full(); }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) full(); }
    private void full() { WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()); c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsetsCompat.Type.systemBars()); }
}
`);
fs.copyFileSync('debug.keystore', A + 'debug.keystore'); let g = fs.readFileSync(A + 'build.gradle', 'utf8'); g = g.replace(/versionCode\s*=?\s*\d+/, (m) => m.replace(/\d+$/, v)).replace(/versionName\s*=?\s*"[^"]*"/, (m) => m.replace(/"[^"]*"/, `"1.0.${v}"`)); if (!g.includes(`versionName`) || !/buildTypes\s*\{/.test(g)) throw Error('build.gradle changed shape');
g = g.replace(/buildTypes\s*\{/, `signingConfigs { debug { storeFile file('debug.keystore'); storePassword 'android'; keyAlias 'androiddebugkey'; keyPassword 'android' } }\n    buildTypes {`); g = g.replace(/dependencies\s*\{/, `dependencies {\n    implementation "androidx.core:core:$androidxCoreVersion"`); fs.writeFileSync(A + 'build.gradle', g); console.log('android ready, version', v);
