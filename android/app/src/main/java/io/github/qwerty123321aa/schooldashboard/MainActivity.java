package io.github.qwerty123321aa.schooldashboard;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(SchoolWidgetPlugin.class);
        registerPlugin(SchoolUpdates.class);
        super.onCreate(state);
    }
}
