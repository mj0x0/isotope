import QtQuick;
import QtQuick.Layouts;
import org.kde.kwin;
import org.kde.plasma.components as PC3;
import org.kde.plasma.core as PlasmaCore;

PlasmaCore.Dialog {
    id: root;
    
    property var desktop: ({});
    property var activity: ({});
    property var output: ({});

    property int engineType: 0;
    property var engineSettings: ({});
    
    property rect screenGeometry;
    x: (screenGeometry.x + screenGeometry.width / 2) - width / 2;
    y: (screenGeometry.y + screenGeometry.height / 2) - height / 2;

    type: PlasmaCore.Dialog.OnScreenDisplay;
    flags: Qt.Popup | Qt.WindowStaysOnTopHint;
    location: PlasmaCore.Types.Floating;
    hideOnWindowDeactivate: true;
    
    function show(desktop, activity, output, engineType, engineSettings) {
        this.desktop = desktop;
        this.activity = activity;
        this.output = output;

        this.engineType = engineType;
        this.engineSettings = engineSettings;
                
        // Update current screen information
        this.screenGeometry = Workspace.clientArea(KWin.MaximizeArea, output, desktop);
        
        // Show the popup
        this.visible = true;
    }
    
    function hide() {
        this.visible = false;
    }

    function saveEngineTypeFn() {
        this.saveSettings(
            this.desktop,
            this.activity,
            this.output,
            this.engineType,
            undefined,
        );
    }

    function saveSettingsFn() {
        this.saveSettings(
            this.desktop,
            this.activity,
            this.output,
            this.engineType,
            this.engineSettings,
        );
    }

    function hasProp(prop) {
        return this.engineSettings.hasOwnProperty(prop);
    }
    
    signal saveSettings(desktop: var, activity: var, output: var, engineType: int, engineSettings: var);
    signal resetSettings(desktop: var, activity: var, output: var);

    

                
    mainItem: GridLayout {
        columns: 2;
        // i feel like PlasmaCore.Dialog incorrectly implements this because theres no padding
        Layout.alignment: Qt.AlignHCenter;
        columnSpacing: 10;
        Layout.margins: 20;
        // change biggestLabel to be the id of whatever label is biggest
        Layout.preferredWidth: biggestLabel.implicitWidth * 2;

        PC3.Label {
            text: "Engine:";
        }
        PC3.ComboBox {
            textRole: "text";
            valueRole: "value";
            model: [
                { text: "Binary Tree", value: 0 },
                { text: "Half", value: 1 },
                { text: "Three Column", value: 2 },
                { text: "Pillars", value: 3 },
                { text: "Pager", value: 4 },
                { text: "Scrolling", value: 6 },
            ];
            currentIndex: indexOfValue(root.engineType);
            popup.y: height;
            onActivated: (idx) => {
                root.engineType = model[idx].value;
                root.saveEngineTypeFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("rotateLayout");
            text: "Rotate Layout:";
        }
        PC3.CheckBox {
            visible: root.hasProp("rotateLayout");
            checked: root.engineSettings.rotateLayout ?? false;
            onClicked: {
                root.engineSettings.rotateLayout = !root.engineSettings.rotateLayout;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("swapInsertSide");
            text: "Swap Insert Side:";
        }
        PC3.CheckBox {
            visible: root.hasProp("swapInsertSide");
            checked: root.engineSettings.swapInsertSide ?? false;
            onClicked: {
                root.engineSettings.swapInsertSide = !root.engineSettings.swapInsertSide;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("middleSplit");
            text: "Middle Split:";
        }
        // why does PC3 not have a double spin box???
        PC3.SpinBox {
            visible: root.hasProp("middleSplit");
            from: 15;
            to: 85;
            value: root.engineSettings.middleSplit * 100 ?? 50;
            onValueModified: {
                root.engineSettings.middleSplit = this.value / 100;
                root.saveSettingsFn();
            }
        }
        PC3.Label {
            visible: root.hasProp("side1Size");
            text: "Side 1 Size:";
        }
        PC3.SpinBox {
            visible: root.hasProp("side1Size");
            from: 15;
            to: (0.85 - root.engineSettings.side2Size) * 100 ?? 70;
            value: root.engineSettings.side1Size * 100 ?? 25;
            onValueModified: {
                root.engineSettings.side1Size = this.value / 100;
                root.saveSettingsFn();
            }
        }
        PC3.Label {
            visible: root.hasProp("side2Size");
            text: "Side 2 Size:";
        }
        PC3.SpinBox {
            visible: root.hasProp("side2Size");
            from: 15;
            to: (0.85 - root.engineSettings.side1Size) * 100 ?? 70;
            value: root.engineSettings.side2Size * 100 ?? 25;
            onValueModified: {
                root.engineSettings.side2Size = this.value / 100;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("pillarCount");
            text: "Pillars:";
        }
        PC3.SpinBox {
            visible: root.hasProp("pillarCount");
            from: 1;
            to: 10;
            value: root.engineSettings.pillarCount ?? 3;
            onValueModified: {
                root.engineSettings.pillarCount = this.value;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("pageWidth");
            text: "Page Width:";
        }
        PC3.SpinBox {
            visible: root.hasProp("pageWidth");
            from: 15;
            to: 20;
            value: root.engineSettings.pageWidth * 100 ?? 15;
            onValueModified: {
                root.engineSettings.pageWidth = this.value / 100;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("columnWidth");
            text: "Column Width %:";
        }
        PC3.SpinBox {
            visible: root.hasProp("columnWidth");
            from: 20;
            to: 100;
            value: root.engineSettings.columnWidth * 100 ?? 50;
            onValueModified: {
                root.engineSettings.columnWidth = this.value / 100;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("scroller");
            text: "Scroller:";
        }
        PC3.ComboBox {
            visible: root.hasProp("scroller");
            textRole: "text";
            valueRole: "value";
            model: [
                { text: "Lazy", value: 0 },
                { text: "Centered", value: 1 },
                { text: "Grouped", value: 2 },
                { text: "On Overflow", value: 3 },
            ];
            currentIndex: indexOfValue(root.engineSettings.scroller ?? 0);
            popup.y: height;
            onActivated: (idx) => {
                root.engineSettings.scroller = model[idx].value;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("centerWhenFits");
            text: "Center Grid When It Fits:";
        }
        PC3.CheckBox {
            visible: root.hasProp("centerWhenFits");
            checked: root.engineSettings.centerWhenFits ?? false;
            onClicked: {
                root.engineSettings.centerWhenFits = !root.engineSettings.centerWhenFits;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            id: biggestLabel;
            visible: root.hasProp("alwaysCenterSingleColumn");
            text: "Always Center Single Column:";
        }
        PC3.CheckBox {
            visible: root.hasProp("alwaysCenterSingleColumn");
            checked: root.engineSettings.alwaysCenterSingleColumn ?? false;
            onClicked: {
                root.engineSettings.alwaysCenterSingleColumn = !root.engineSettings.alwaysCenterSingleColumn;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("maximizeSingleColumn");
            text: "Maximize Single Column:";
        }
        PC3.CheckBox {
            visible: root.hasProp("maximizeSingleColumn");
            checked: root.engineSettings.maximizeSingleColumn ?? false;
            onClicked: {
                root.engineSettings.maximizeSingleColumn = !root.engineSettings.maximizeSingleColumn;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("presetWidths");
            text: "Preset Widths:";
        }
        PC3.TextField {
            visible: root.hasProp("presetWidths");
            text: root.engineSettings.presetWidths ?? "";
            onEditingFinished: {
                root.engineSettings.presetWidths = this.text;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("columnWidthStep");
            text: "Column Width Step %:";
        }
        PC3.SpinBox {
            visible: root.hasProp("columnWidthStep");
            from: 1;
            to: 50;
            value: root.engineSettings.columnWidthStep * 100 ?? 10;
            onValueModified: {
                root.engineSettings.columnWidthStep = this.value / 100;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("windowHeightStep");
            text: "Window Height Step %:";
        }
        PC3.SpinBox {
            visible: root.hasProp("windowHeightStep");
            from: 1;
            to: 50;
            value: root.engineSettings.windowHeightStep * 100 ?? 10;
            onValueModified: {
                root.engineSettings.windowHeightStep = this.value / 100;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("manualScrollStep");
            text: "Manual Scroll Step px:";
        }
        PC3.SpinBox {
            visible: root.hasProp("manualScrollStep");
            from: 1;
            to: 10000;
            stepSize: 10;
            value: root.engineSettings.manualScrollStep ?? 200;
            onValueModified: {
                root.engineSettings.manualScrollStep = this.value;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("insertionStyle");
            text: "Insertion Style:";
        }
        // btree insertion style
        PC3.ComboBox {
            visible: root.hasProp("insertionStyle") && root.engineType === 0;
            model: ["Shallow", "Dwindle", "Spiral"];
            currentIndex: root.engineSettings.insertionStyle ?? 0;
            popup.y: height;
            onActivated: (idx) => {
                root.engineSettings.insertionStyle = idx;
                root.saveSettingsFn();
            }
        }
        // pillars insertion style
        PC3.ComboBox {
            visible: root.hasProp("insertionStyle") && root.engineType === 3;
            model: ["Rows", "Snake", "Rows Up", "Snake Up"];
            currentIndex: root.engineSettings.insertionStyle ?? 0;
            popup.y: height;
            onActivated: (idx) => {
                root.engineSettings.insertionStyle = idx;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("keepMaster");
            text: "Keep Master:";
        }
        PC3.CheckBox {
            visible: root.hasProp("keepMaster");
            checked: root.engineSettings.keepMaster ?? false;
            onClicked: {
                root.engineSettings.keepMaster = !root.engineSettings.keepMaster;
                root.saveSettingsFn();
            }
        }

        PC3.Label {
            visible: root.hasProp("insertInActive");
            text: "Insert in Active Tile:";
        }
        PC3.CheckBox {
            visible: root.hasProp("insertInActive");
            checked: root.engineSettings.insertInActive ?? false;
            onClicked: {
                root.engineSettings.insertInActive = !root.engineSettings.insertInActive;
                root.saveSettingsFn();
            }
        }

        PC3.Button {
            Layout.columnSpan: 2;
            Layout.fillWidth: true;
            text: "Reset to Default Settings";
            onClicked: {
                root.resetSettings(
                    root.desktop,
                    root.activity,
                    root.output,
                );
            }
        }
  
        PC3.Button {
            Layout.columnSpan: 2;
            Layout.fillWidth: true;
            text: "Close Menu";
            onClicked: {
                root.hide();
            }
        }
    }
}