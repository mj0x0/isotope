// rules.qml - reads ~/.config/poloniumrulesrc through plasmashell scripting and watches it for changes

import QtQuick;
import QtCore;
import Qt.labs.folderlistmodel;
import org.kde.kwin;

Item {
    id: root;

    signal loaded(string json);
    signal unavailable();

    property int attempts: 0;

    // fixed script, no user data is ever interpolated into it
    readonly property string dumpScript:
        "var out = { rules: {}, desktops: {}, settings: {} };" +
        "var r = ConfigFile('poloniumrulesrc', 'rules');" +
        "var subs = r.groupList;" +
        "for (var i = 0; i < subs.length; ++i) {" +
        "    var g = ConfigFile(r, subs[i]);" +
        "    var ks = g.keyList;" +
        "    var m = {};" +
        "    for (var j = 0; j < ks.length; ++j) {" +
        "        m[ks[j]] = String(g.readEntry(ks[j]));" +
        "    }" +
        "    out.rules[subs[i]] = m;" +
        "}" +
        "var d = ConfigFile('poloniumrulesrc', 'desktops');" +
        "var dks = d.keyList;" +
        "for (var k = 0; k < dks.length; ++k) {" +
        "    out.desktops[dks[k]] = String(d.readEntry(dks[k]));" +
        "}" +
        "var se = ConfigFile('poloniumrulesrc', 'settings');" +
        "var sks = se.keyList;" +
        "for (var l = 0; l < sks.length; ++l) {" +
        "    out.settings[sks[l]] = String(se.readEntry(sks[l]));" +
        "}" +
        "print(JSON.stringify(out));";

    function load() {
        attempts = 0;
        dumpCall.call();
    }

    DBusCall {
        id: dumpCall;

        service: "org.kde.plasmashell";
        path: "/PlasmaShell";
        dbusInterface: "org.kde.PlasmaShell";
        method: "evaluateScript";
        arguments: [root.dumpScript];

        onFinished: (returnValue) => {
            root.loaded(String(returnValue && returnValue.length ? returnValue[0] : "").trim());
        }
        onFailed: {
            root.attempts += 1;
            if (root.attempts < 20) {
                retry.restart();
            } else {
                root.unavailable();
            }
        }
    }

    Timer {
        id: retry;

        interval: 3000;
        onTriggered: dumpCall.call();
    }

    FolderListModel {
        id: watch;

        folder: StandardPaths.writableLocation(StandardPaths.ConfigLocation);
        nameFilters: ["poloniumrulesrc"];
        showDirs: false;

        property var lastModified: null;

        // first call only baselines so startup does not double-load
        function check() {
            const modified = count > 0 ? String(get(0, "fileModified")) : "absent";
            if (lastModified !== null && modified !== lastModified) {
                debounce.restart();
            }
            lastModified = modified;
        }

        onCountChanged: check();
        onDataChanged: check();
    }

    Timer {
        interval: 1000;
        running: true;
        repeat: true;
        onTriggered: watch.check();
    }

    Timer {
        id: debounce;

        interval: 250;
        onTriggered: root.load();
    }
}
