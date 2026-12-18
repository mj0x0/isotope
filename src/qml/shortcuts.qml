// shortcuts.qml - Shortcuts

import QtQuick;
import org.kde.kwin;

Item {
    id: shortcuts;
    
    function toggleActiveTiling() {
        return toggleActiveTilingObj;
    }
    ShortcutHandler {
        id: toggleActiveTilingObj;
        
        name: "PoloniumToggleActiveTiling";
        text: "Isotope: Toggle Tiling on Active Window";
        sequence: "Meta+Shift+Space";
    }
    // no default shortcuts for specific engines
    function setEngineBTree() {
        return setEngineBTreeObj;
    }
    ShortcutHandler {
        id: setEngineBTreeObj;
        
        name: "PoloniumSetEngineBTree";
        text: "Isotope: Use Binary Tree Engine";
        sequence: "";
    }
    function setEngineHalf() {
        return setEngineHalfObj;
    }
    ShortcutHandler {
        id: setEngineHalfObj;
        
        name: "PoloniumSetEngineHalf";
        text: "Isotope: Use Half Engine";
        sequence: "";
    }
    function setEngineThreeColumn() {
        return setEngineThreeColumnObj;
    }
    ShortcutHandler {
        id: setEngineThreeColumnObj;
        
        name: "PoloniumSetEngineThreeColumn";
        text: "Isotope: Use Three Column Engine";
        sequence: "";
    }
    function setEnginePillars() {
        return setEnginePillarsObj;
    }
    ShortcutHandler {
        id: setEnginePillarsObj;
        
        name: "PoloniumSetEnginePillars";
        text: "Isotope: Use Pillars Engine";
        sequence: "";
    }
    function setEnginePager() {
        return setEnginePagerObj;
    }
    ShortcutHandler {
        id: setEnginePagerObj;
        
        name: "PoloniumSetEnginePager";
        text: "Isotope: Use Pager Engine";
        sequence: "";
    }
    function setEngineKWin() {
        return setEngineKWinObj;
    }
    ShortcutHandler {
        id: setEngineKWinObj;
        
        name: "PoloniumSetEngineKWin";
        text: "Isotope: Use KWin Engine";
        sequence: "";
    }

    function setEngineScrolling() {
        return setEngineScrollingObj;
    }
    ShortcutHandler {
        id: setEngineScrollingObj;

        name: "PoloniumSetEngineScrolling";
        text: "Isotope: Use Scrolling Engine";
        sequence: "";
    }

    function activateAbove() {
        return activateAboveObj;
    }
    ShortcutHandler {
        id: activateAboveObj;
        
        name: "PoloniumActivateAbove";
        text: "Isotope: Activate Above";
        sequence: "Meta+K";
    }

    function activateBelow() {
        return activateBelowObj;
    }
    ShortcutHandler {
        id: activateBelowObj;
        
        name: "PoloniumActivateBelow";
        text: "Isotope: Activate Below";
        sequence: "Meta+J";
    }

    function activateLeft() {
        return activateLeftObj;
    }
    ShortcutHandler {
        id: activateLeftObj;
        
        name: "PoloniumActivateLeft";
        text: "Isotope: Activate Left";
        sequence: "Meta+H";
    }

    function activateRight() {
        return activateRightObj;
    }
    ShortcutHandler {
        id: activateRightObj;
        
        name: "PoloniumActivateRight";
        text: "Isotope: Activate Right";
        sequence: "Meta+L";
    }

    function placeAbove() {
        return placeAboveObj;
    }
    ShortcutHandler {
        id: placeAboveObj;
        
        name: "PoloniumPlaceAbove";
        text: "Isotope: Place Window Above";
        sequence: "Meta+Shift+K";
    }

    function placeBelow() {
        return placeBelowObj;
    }
    ShortcutHandler {
        id: placeBelowObj;
        
        name: "PoloniumPlaceBelow";
        text: "Isotope: Place Window Below";
        sequence: "Meta+Shift+J";
    }

    function placeLeft() {
        return placeLeftObj;
    }
    ShortcutHandler {
        id: placeLeftObj;
        
        name: "PoloniumPlaceLeft";
        text: "Isotope: Place Window Left";
        sequence: "Meta+Shift+H";
    }

    function placeRight() {
        return placeRightObj;
    }
    ShortcutHandler {
        id: placeRightObj;
        
        name: "PoloniumPlaceRight";
        text: "Isotope: Place Window Right";
        sequence: "Meta+Shift+L";
    }

    function resizeUp() {
        return resizeUpObj;
    }
    ShortcutHandler {
        id: resizeUpObj;
        
        name: "PoloniumResizeUp";
        text: "Isotope: Resize Tile Up";
        sequence: "Meta+Ctrl+K";
    }

    function resizeDown() {
        return resizeDownObj;
    }
    ShortcutHandler {
        id: resizeDownObj;
        
        name: "PoloniumResizeDown";
        text: "Isotope: Resize Tile Down";
        sequence: "Meta+Ctrl+J";
    }

    function resizeLeft() {
        return resizeLeftObj;
    }
    ShortcutHandler {
        id: resizeLeftObj;
        
        name: "PoloniumResizeLeft";
        text: "Isotope: Resize Tile Left";
        sequence: "Meta+Ctrl+H";
    }

    function resizeRight() {
        return resizeRightObj;
    }
    ShortcutHandler {
        id: resizeRightObj;
        
        name: "PoloniumResizeRight";
        text: "Isotope: Resize Tile Right";
        sequence: "Meta+Ctrl+L";
    }
    
    function toggleSettingsMenu() {
        return toggleSettingsMenuObj;
    }
    ShortcutHandler {
        id: toggleSettingsMenuObj;
        
        name: "PoloniumToggleSettingsMenu";
        text: "Isotope: Toggle Settings Menu";
        sequence: "Meta+\\";
    }
 
    function cycleEngine() {
        return cycleEngineObj;
    }
    ShortcutHandler {
        id: cycleEngineObj;
        
        name: "PoloniumCycleEngine";
        text: "Isotope: Cycle Engine";
        sequence: "Meta+|";
    }
    function rotateLayout() {
        return rotateLayoutObj;
    }
    ShortcutHandler {
        id: rotateLayoutObj;

        name: "PoloniumRotateLayout";
        text: "Isotope: Rotate Layout";
        sequence: "";
    }

    function moveColumnLeft() {
        return moveColumnLeftObj;
    }
    ShortcutHandler {
        id: moveColumnLeftObj;

        name: "PoloniumMoveColumnLeft";
        text: "Isotope: Move Column Left";
        sequence: "";
    }

    function moveColumnRight() {
        return moveColumnRightObj;
    }
    ShortcutHandler {
        id: moveColumnRightObj;

        name: "PoloniumMoveColumnRight";
        text: "Isotope: Move Column Right";
        sequence: "";
    }

    function consumeOrExpelWindow() {
        return consumeOrExpelWindowObj;
    }
    ShortcutHandler {
        id: consumeOrExpelWindowObj;

        name: "PoloniumConsumeOrExpelWindow";
        text: "Isotope: Consume or Expel Window";
        sequence: "";
    }

    function cycleColumnWidth() {
        return cycleColumnWidthObj;
    }
    ShortcutHandler {
        id: cycleColumnWidthObj;

        name: "PoloniumCycleColumnWidth";
        text: "Isotope: Cycle Column Preset Widths";
        sequence: "";
    }

    function toggleScratchpad() {
        return toggleScratchpadObj;
    }
    ShortcutHandler {
        id: toggleScratchpadObj;

        name: "PoloniumToggleScratchpad";
        text: "Isotope: Toggle Scratchpad";
        sequence: "";
    }
    /*
    function getSwitchThreeColumn() {
        return switchThreeColumn;
    }
    ShortcutHandler {
        id: switchThreeColumn;
        
        name: "PoloniumSwitchThreeColumn";
        text: "Isotope: Use Three Column Engine";
        sequence: "";
    }
    
    function getSwitchMonocle() {
        return switchMonocle;
    }
    ShortcutHandler {
        id: switchMonocle;
        
        name: "PoloniumSwitchMonocle";
        text: "Isotope: Use Monocle Engine";
        sequence: "";
    }
    
    function getSwitchKwin() {
        return switchKwin;
    }
    ShortcutHandler {
        id: switchKwin;
        
        name: "PoloniumSwitchKwin";
        text: "Isotope: Use KWin Engine";
        sequence: "";
      }
      */
}
